using Microsoft.EntityFrameworkCore;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Enums;
using TaskManager.Tests.TestSupport;

namespace TaskManager.Tests.Data;

public sealed class TaskItemPersistenceTests : IDisposable
{
    private readonly SqliteTestDatabase _database = new();
    private readonly Guid _ana;
    private readonly Guid _ben;
    private readonly Guid _categoryId;

    public TaskItemPersistenceTests()
    {
        using var context = _database.CreateContext();
        var ana = TestUsers.Create("Ana");
        var ben = TestUsers.Create("Ben");
        context.Users.AddRange(ana, ben);
        _ana = ana.Id;
        _ben = ben.Id;

        var category = new Category { Id = Guid.NewGuid(), Name = "Backend" };
        context.Categories.Add(category);
        _categoryId = category.Id;

        context.TaskItems.AddRange(
            NewTask("Add indexes", TaskItemStatus.Pending, _ana, category.Id),
            NewTask("Write tests", TaskItemStatus.InProgress, _ana, category.Id),
            NewTask("Ship release", TaskItemStatus.Completed, _ben, category.Id),
            NewTask("Review PR", TaskItemStatus.InProgress, _ben, null));

        context.SaveChanges();
    }

    [Fact]
    public async Task Status_RoundTripsThroughTheProvider()
    {
        await using var context = _database.CreateContext();

        var inProgress = await context.TaskItems
            .Where(t => t.Status == TaskItemStatus.InProgress)
            .Select(t => t.Title)
            .OrderBy(title => title)
            .ToListAsync();

        Assert.Equal(["Review PR", "Write tests"], inProgress);
    }

    [Fact]
    public async Task AssignedTo_FiltersOnTheServer()
    {
        await using var context = _database.CreateContext();

        var count = await context.TaskItems.CountAsync(t => t.AssignedToId == _ana);

        Assert.Equal(2, count);
    }

    [Fact]
    public async Task Paging_IsStableWhenOrderedByTitle()
    {
        await using var context = _database.CreateContext();
        var query = context.TaskItems.OrderBy(t => t.Title).Select(t => t.Title);

        var first = await query.Skip(0).Take(2).ToListAsync();
        var second = await query.Skip(2).Take(2).ToListAsync();

        Assert.Equal(["Add indexes", "Review PR"], first);
        Assert.Equal(["Ship release", "Write tests"], second);
    }

    [Fact]
    public async Task Category_CanBeNull()
    {
        await using var context = _database.CreateContext();

        var task = await context.TaskItems.SingleAsync(t => t.Title == "Review PR");

        Assert.Null(task.CategoryId);
    }

    [Fact]
    public async Task UnknownCreator_IsRejectedByTheForeignKey()
    {
        await using var context = _database.CreateContext();
        context.TaskItems.Add(new TaskItem { Id = Guid.NewGuid(), Title = "Orphan", CreatedById = Guid.NewGuid() });

        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
    }

    [Fact]
    public async Task DeletingACategory_LeavesItsTasksInPlace()
    {
        await using (var context = _database.CreateContext())
        {
            var category = await context.Categories.SingleAsync(c => c.Id == _categoryId);
            context.Categories.Remove(category);
            await context.SaveChangesAsync();
        }

        await using var verify = _database.CreateContext();
        var task = await verify.TaskItems.Include(t => t.Category).SingleAsync(t => t.Title == "Add indexes");
        Assert.Equal(_categoryId, task.CategoryId);
        Assert.Null(task.Category);
    }

    private TaskItem NewTask(string title, TaskItemStatus status, Guid assignedTo, Guid? categoryId) => new()
    {
        Id = Guid.NewGuid(),
        Title = title,
        Status = status,
        Priority = Priority.Medium,
        DueDate = DateTime.UtcNow.AddDays(5),
        CategoryId = categoryId,
        AssignedToId = assignedTo,
        CreatedById = _ana,
    };

    public void Dispose() => _database.Dispose();
}
