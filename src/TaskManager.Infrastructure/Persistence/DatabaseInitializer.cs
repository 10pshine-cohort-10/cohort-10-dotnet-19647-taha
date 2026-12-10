using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace TaskManager.Infrastructure.Persistence;

public sealed class DatabaseInitializer
{
    private readonly AppDbContext _context;
    private readonly ILogger<DatabaseInitializer> _logger;

    public DatabaseInitializer(AppDbContext context, ILogger<DatabaseInitializer> logger)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task InitialiseAsync(CancellationToken cancellationToken = default)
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
}