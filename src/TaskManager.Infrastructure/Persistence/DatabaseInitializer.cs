using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using TaskManager.Domain.Constants;
using TaskManager.Domain.Entities;

namespace TaskManager.Infrastructure.Persistence;

public sealed class DatabaseInitializer
{
    private readonly AppDbContext _context;
    private readonly UserManager<User> _userManager;
    private readonly RoleManager<IdentityRole<Guid>> _roleManager;
    private readonly SeedAdminOptions _seedAdmin;
    private readonly ILogger<DatabaseInitializer> _logger;

    public DatabaseInitializer(
        AppDbContext context,
        UserManager<User> userManager,
        RoleManager<IdentityRole<Guid>> roleManager,
        IOptions<SeedAdminOptions> seedAdmin,
        ILogger<DatabaseInitializer> logger)
    {
        ArgumentNullException.ThrowIfNull(seedAdmin);

        _context = context ?? throw new ArgumentNullException(nameof(context));
        _userManager = userManager ?? throw new ArgumentNullException(nameof(userManager));
        _roleManager = roleManager ?? throw new ArgumentNullException(nameof(roleManager));
        _seedAdmin = seedAdmin.Value;
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task InitialiseAsync(CancellationToken cancellationToken = default)
    {
        await MigrateAsync(cancellationToken);
        await SeedRolesAsync();
        await SeedAdminAsync(cancellationToken);
    }

    private async Task MigrateAsync(CancellationToken cancellationToken)
    {
        var pending = (await _context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
        if (pending.Count == 0)
        {
            _logger.LogInformation("Database schema is up to date");
            return;
        }

        _logger.LogInformation("Applying {Count} pending migration(s): {Migrations}", pending.Count, pending);
        await _context.Database.MigrateAsync(cancellationToken);
    }

    private async Task SeedRolesAsync()
    {
        foreach (var roleName in Roles.All)
        {
            if (await _roleManager.RoleExistsAsync(roleName))
            {
                continue;
            }

            var role = new IdentityRole<Guid>(roleName);
            IdentityResult result;
            try
            {
                result = await _roleManager.CreateAsync(role);
            }
            catch (DbUpdateException)
            {
                // Another instance starting at the same time can create the role first; RoleNameIndex
                // then rejects this insert. Carry on only if the role really exists now.
                if (!await RoleWasCreatedElsewhereAsync(role))
                {
                    throw;
                }

                continue;
            }

            if (result.Succeeded)
            {
                _logger.LogInformation("Created role {Role}", roleName);
            }
            else if (!await RoleWasCreatedElsewhereAsync(role))
            {
                EnsureSucceeded(result, $"create role '{roleName}'");
            }
        }
    }

    private async Task<bool> RoleWasCreatedElsewhereAsync(IdentityRole<Guid> role)
    {
        _context.Entry(role).State = EntityState.Detached;
        var exists = await _roleManager.RoleExistsAsync(role.Name!);
        if (exists)
        {
            _logger.LogInformation("Role {Role} was created by another instance", role.Name);
        }

        return exists;
    }

    private async Task SeedAdminAsync(CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_seedAdmin.Email) || string.IsNullOrWhiteSpace(_seedAdmin.Password))
        {
            _logger.LogWarning("SeedAdmin:Email or SeedAdmin:Password is not set, so no default admin was created");
            return;
        }

        var existing = await FindSeedAccountAsync(cancellationToken);
        if (existing is not null)
        {
            await CheckExistingAccountAsync(existing);
            return;
        }

        var admin = new User
        {
            UserName = _seedAdmin.Email,
            Email = _seedAdmin.Email,
            EmailConfirmed = true,
            FullName = _seedAdmin.FullName,
        };

        // Create and role assignment succeed together, so a failure can't leave an admin without the role.
        await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var created = await _userManager.CreateAsync(admin, _seedAdmin.Password);
            if (!created.Succeeded && IsDuplicateAccount(created))
            {
                // Another instance committed the account after the lookup above.
                await transaction.RollbackAsync(cancellationToken);
                await CheckAccountCreatedElsewhereAsync(cancellationToken);
                return;
            }

            EnsureSucceeded(created, "create the default admin");
            EnsureSucceeded(await _userManager.AddToRoleAsync(admin, Roles.Admin), "assign the Admin role");
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Another instance inserted the same email at the same moment and the unique index rejected
            // this one. Roll back, then accept the account only if it exists now.
            await transaction.RollbackAsync(cancellationToken);
            _context.ChangeTracker.Clear();
            if (await FindSeedAccountAsync(cancellationToken) is null)
            {
                throw;
            }

            await CheckAccountCreatedElsewhereAsync(cancellationToken);
            return;
        }

        _logger.LogInformation("Created default admin {Email}", _seedAdmin.Email);
    }

    private Task<User?> FindSeedAccountAsync(CancellationToken cancellationToken)
    {
        var normalizedEmail = _userManager.NormalizeEmail(_seedAdmin.Email);
        return _userManager.Users
            .IgnoreQueryFilters()
            .SingleOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);
    }

    private async Task CheckAccountCreatedElsewhereAsync(CancellationToken cancellationToken)
    {
        _context.ChangeTracker.Clear();
        var existing = await FindSeedAccountAsync(cancellationToken)
            ?? throw new InvalidOperationException(
                "Could not create the default admin: its email was reported as taken, but no account has it.");

        _logger.LogInformation("Default admin {Email} was created by another instance", _seedAdmin.Email);
        await CheckExistingAccountAsync(existing);
    }

    // Never promote an existing account on the strength of its email alone.
    // The registrant chose their own password, so they could be anyone.
    private async Task CheckExistingAccountAsync(User existing)
    {
        if (!await _userManager.IsInRoleAsync(existing, Roles.Admin))
        {
            _logger.LogError(
                "An account with {Email} already exists without the Admin role, so it was not promoted. " +
                "Use a different SeedAdmin:Email or remove that account.",
                _seedAdmin.Email);
        }
        else if (existing.IsDeleted)
        {
            _logger.LogError(
                "The default admin {Email} exists but is deactivated, so it can't sign in. " +
                "Restore that account or use a different SeedAdmin:Email.",
                _seedAdmin.Email);
        }
        else
        {
            _logger.LogInformation("Default admin {Email} already exists", _seedAdmin.Email);
        }
    }

    private static bool IsDuplicateAccount(IdentityResult result) =>
        result.Errors.Any()
        && result.Errors.All(error => error.Code is "DuplicateUserName" or "DuplicateEmail");

    private static void EnsureSucceeded(IdentityResult result, string action)
    {
        if (result.Succeeded)
        {
            return;
        }

        var errors = string.Join(", ", result.Errors.Select(e => e.Description));
        throw new InvalidOperationException($"Could not {action}: {errors}");
    }
}