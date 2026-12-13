using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Services;

internal static class CategoryLock
{
    // Task writes that link a category and the deletion of that category each take an update lock
    // on the category row first, so they run one after the other and a task can't stay linked to a
    // deleted category. The lock is held until the returned transaction ends.
    // The InMemory provider used in tests has no transactions or row locks, so there this returns null.
    public static async Task<IDbContextTransaction?> AcquireAsync(
        AppDbContext context,
        Guid? categoryId,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(context);

        if (categoryId is not { } id || !context.Database.IsRelational())
        {
            return null;
        }

        var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            await context.Database.ExecuteSqlAsync(
                $"SELECT [Id] FROM [Categories] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {id}",
                cancellationToken);
            return transaction;
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }
}
