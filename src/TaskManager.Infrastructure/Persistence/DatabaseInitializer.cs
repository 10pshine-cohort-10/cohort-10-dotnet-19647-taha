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
        var admin = await _userManager.Users
            .IgnoreQueryFilters()
            .SingleOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);

        if (admin is null)
        {
            admin = new User
            {
                UserName = _seedAdmin.Email,
                Email = _seedAdmin.Email,
                EmailConfirmed = true,
                FullName = _seedAdmin.FullName,
            };

            EnsureSucceeded(await _userManager.CreateAsync(admin, _seedAdmin.Password), "create the default admin");
            _logger.LogInformation("Created default admin {Email}", _seedAdmin.Email);
        }

        if (!await _userManager.IsInRoleAsync(admin, Roles.Admin))
        {
            EnsureSucceeded(await _userManager.AddToRoleAsync(admin, Roles.Admin), "assign the Admin role");
            _logger.LogInformation("Assigned role {Role} to {Email}", Roles.Admin, _seedAdmin.Email);
        }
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