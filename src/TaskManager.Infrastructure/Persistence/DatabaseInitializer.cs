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
        foreach (var role in Roles.All)
        {
            if (await _roleManager.RoleExistsAsync(role))
            {
                continue;
            }

            EnsureSucceeded(await _roleManager.CreateAsync(new IdentityRole<Guid>(role)), $"create role '{role}'");
            _logger.LogInformation("Created role {Role}", role);
        }
    }

    private async Task SeedAdminAsync(CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_seedAdmin.Email) || string.IsNullOrWhiteSpace(_seedAdmin.Password))
        {
            _logger.LogWarning("SeedAdmin:Email or SeedAdmin:Password is not set, so no default admin was created");
            return;
        }

        var normalizedEmail = _userManager.NormalizeEmail(_seedAdmin.Email);
        var existing = await _userManager.Users
            .IgnoreQueryFilters()
            .SingleOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);

        if (existing is not null)
        {
            // Never promote an existing account on the strength of its email alone.
            // The registrant chose their own password, so they could be anyone.
            if (await _userManager.IsInRoleAsync(existing, Roles.Admin))
            {
                _logger.LogInformation("Default admin {Email} already exists", _seedAdmin.Email);
            }
            else
            {
                _logger.LogError(
                    "An account with {Email} already exists without the Admin role, so it was not promoted. " +
                    "Use a different SeedAdmin:Email or remove that account.",
                    _seedAdmin.Email);
            }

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

        EnsureSucceeded(await _userManager.CreateAsync(admin, _seedAdmin.Password), "create the default admin");
        EnsureSucceeded(await _userManager.AddToRoleAsync(admin, Roles.Admin), "assign the Admin role");
        await transaction.CommitAsync(cancellationToken);

        _logger.LogInformation("Created default admin {Email}", _seedAdmin.Email);
    }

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