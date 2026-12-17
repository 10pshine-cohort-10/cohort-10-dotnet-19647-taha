using Microsoft.EntityFrameworkCore;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Enums;
using TaskManager.Tests.TestSupport;

namespace TaskManager.Tests.Data;

public sealed class SoftDeleteTests : IDisposable
{
    private readonly SqliteTestDatabase _database = new();

    [Fact]
    public async Task Remove_KeepsTheRowAndSetsTheFlag()
    {
        var id = await SeedCategoryAsync("Backend");

        await using (var context = _database.CreateContext())
        {
            var category = await context.Categories.SingleAsync(c => c.Id == id);
            context.Categories.Remove(category);
            await context.SaveChangesAsync();
        }

        await using var verify = _database.CreateContext();
        Assert.False(await verify.Categories.AnyAsync(c => c.Id == id));
        var stored = await verify.Categories.IgnoreQueryFilters().SingleAsync(c => c.Id == id);
        Assert.True(stored.IsDeleted);
        Assert.NotNull(stored.DeletedAt);
    }

    [Fact]
    public async Task DeletedRows_AreHiddenFromJoinsAsWell()
    {
        var categoryId = await SeedCategoryAsync("Infra");
        var taskId = await SeedTaskAsync("Write the runbook", categoryId);

        await using (var context = _database.CreateContext())
        {
            var task = await context.TaskItems.SingleAsync(t => t.Id == taskId);
            context.TaskItems.Remove(task);
            await context.SaveChangesAsync();
        }

        await using var verify = _database.CreateContext();
        var withCategory = await verify.TaskItems.Include(t => t.Category).ToListAsync();
        Assert.Empty(withCategory);
    }

    [Fact]
    public async Task DeletedCategoryName_CanBeReused()
    {
        var id = await SeedCategoryAsync("Ops");

        await using (var context = _database.CreateContext())
        {
            var category = await context.Categories.SingleAsync(c => c.Id == id);
            context.Categories.Remove(category);
            await context.SaveChangesAsync();
        }

        await SeedCategoryAsync("Ops");

        await using var verify = _database.CreateContext();
        Assert.Equal(2, await verify.Categories.IgnoreQueryFilters().CountAsync(c => c.Name == "Ops"));
    }

    [Fact]
    public async Task DuplicateActiveCategoryName_IsRejected()
    {
        await SeedCategoryAsync("Ops");

        await Assert.ThrowsAsync<DbUpdateException>(() => SeedCategoryAsync("Ops"));
    }

    [Fact]
    public async Task Add_SetsCreatedAt()
    {
        var before = DateTime.UtcNow.AddSeconds(-1);
        var id = await SeedCategoryAsync("Docs");

        await using var verify = _database.CreateContext();
        var stored = await verify.Categories.SingleAsync(c => c.Id == id);
        Assert.True(stored.CreatedAt >= before);
        Assert.Null(stored.UpdatedAt);
    }

    [Fact]
    public async Task Update_SetsUpdatedAt()
    {
        var id = await SeedCategoryAsync("Docs");

        await using (var context = _database.CreateContext())
        {
            var category = await context.Categories.SingleAsync(c => c.Id == id);
            category.Name = "Documentation";
            await context.SaveChangesAsync();
        }

        await using var verify = _database.CreateContext();
        var stored = await verify.Categories.SingleAsync(c => c.Id == id);
        Assert.NotNull(stored.UpdatedAt);
        Assert.Equal("Documentation", stored.Name);
    }

    private async Task<Guid> SeedCategoryAsync(string name)
    {
        await using var context = _database.CreateContext();
        var category = new Category { Id = Guid.NewGuid(), Name = name };
        context.Categories.Add(category);
        await context.SaveChangesAsync();
        return category.Id;
    }

    private async Task<Guid> SeedTaskAsync(string title, Guid categoryId)
    {
        await using var context = _database.CreateContext();
        var creator = TestUsers.Create("Creator");
        context.Users.Add(creator);
        var task = new TaskItem
        {
            Id = Guid.NewGuid(),
            Title = title,
            Status = TaskItemStatus.Pending,
            Priority = Priority.Medium,
            DueDate = DateTime.UtcNow.AddDays(3),
            CategoryId = categoryId,
            CreatedById = creator.Id,
        };
        context.TaskItems.Add(task);
        await context.SaveChangesAsync();
        return task.Id;
    }

    public void Dispose() => _database.Dispose();
}
