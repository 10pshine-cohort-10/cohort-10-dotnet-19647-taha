using Microsoft.EntityFrameworkCore;
using TaskManager.Domain.Entities;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Tests.Persistence;

public sealed class SoftDeleteTests
{
    [Fact]
    public async Task Remove_SetsSoftDeleteFields_AndKeepsTheRow()
    {
        var options = CreateOptions();
        var category = new Category { Name = "Work" };

        await using (var context = new AppDbContext(options))
        {
            context.Categories.Add(category);
            await context.SaveChangesAsync();

            context.Categories.Remove(category);
            await context.SaveChangesAsync();

            Assert.True(category.IsDeleted);
            Assert.NotNull(category.DeletedAt);
        }

        await using var verifyContext = new AppDbContext(options);
        Assert.Equal(1, await verifyContext.Categories.IgnoreQueryFilters().CountAsync());
    }

    [Fact]
    public async Task Categories_ExcludeSoftDeletedRowsFromQueries()
    {
        var options = CreateOptions();
        await using (var context = new AppDbContext(options))
        {
            context.Categories.Add(new Category { Name = "Archived", IsDeleted = true, DeletedAt = DateTime.UtcNow });
            await context.SaveChangesAsync();
        }

        await using var queryContext = new AppDbContext(options);
        Assert.Empty(await queryContext.Categories.ToListAsync());
        Assert.Single(await queryContext.Categories.IgnoreQueryFilters().ToListAsync());
    }

    [Fact]
    public async Task Users_ExcludeSoftDeletedRowsFromQueries_ButIgnoreQueryFiltersFindsThem()
    {
        var options = CreateOptions();
        await using (var context = new AppDbContext(options))
        {
            context.Users.Add(new User
            {
                UserName = "deleted@example.com",
                NormalizedUserName = "DELETED@EXAMPLE.COM",
                Email = "deleted@example.com",
                NormalizedEmail = "DELETED@EXAMPLE.COM",
                FullName = "Deleted User",
                IsDeleted = true,
                DeletedAt = DateTime.UtcNow,
            });
            await context.SaveChangesAsync();
        }

        await using var queryContext = new AppDbContext(options);
        Assert.Empty(await queryContext.Users.ToListAsync());
        Assert.Single(await queryContext.Users.IgnoreQueryFilters().ToListAsync());
    }

    [Fact]
    public async Task Insert_SetsCreatedAt_AndLeavesUpdatedAtNull()
    {
        var options = CreateOptions();
        var category = new Category { Name = "New" };

        await using var context = new AppDbContext(options);
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        Assert.NotEqual(default, category.CreatedAt);
        Assert.Null(category.UpdatedAt);
    }

    private static DbContextOptions<AppDbContext> CreateOptions() =>
        new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
}
