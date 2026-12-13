using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TaskManager.Application.Tasks;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Enums;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Persistence;
using TaskManager.Infrastructure.Services;
using TaskManager.Tests.TestSupport;

namespace TaskManager.Tests.Tasks;

public sealed class TaskServiceTests
{
    [Fact]
    public async Task Create_WithoutAssignee_AssignsTheCreator()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");

        var task = await CreateService(context, alice).CreateAsync(new SaveTaskRequest { Title = "  Write report  " });

        Assert.Equal("Write report", task.Title);
        Assert.Equal(alice.Id, task.CreatedById);
        Assert.Equal(alice.Id, task.AssignedToId);
        Assert.Equal("Alice", task.AssignedToName);
        Assert.Equal(Priority.Medium, task.Priority);
    }

    [Fact]
    public async Task Create_AsAdmin_AssignsAnyoneAndSetsDetails()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = await AddUserAsync(context, "Admin");
        var bob = await AddUserAsync(context, "Bob");
        var category = await AddCategoryAsync(context, "Work");
        var dueDate = new DateTime(2027, 1, 15, 0, 0, 0, DateTimeKind.Utc);

        var task = await CreateService(context, admin, isAdmin: true).CreateAsync(new SaveTaskRequest
        {
            Title = "Plan sprint",
            AssignedToId = bob.Id,
            Priority = Priority.High,
            CategoryId = category.Id,
            DueDate = dueDate,
        });

        Assert.Equal(bob.Id, task.AssignedToId);
        Assert.Equal("Bob", task.AssignedToName);
        Assert.Equal(Priority.High, task.Priority);
        Assert.Equal(category.Id, task.CategoryId);
        Assert.Equal("Work", task.CategoryName);
        Assert.Equal(dueDate, task.DueDate);
    }

    [Fact]
    public async Task Create_AsUserAssigningSomeoneElse_ThrowsForbidden()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var bob = await AddUserAsync(context, "Bob");

        await Assert.ThrowsAsync<ForbiddenException>(() => CreateService(context, alice)
            .CreateAsync(new SaveTaskRequest { Title = "Task", AssignedToId = bob.Id }));
        Assert.Empty(await context.TaskItems.ToListAsync());
    }

    [Fact]
    public async Task Create_WithUnknownCategory_ThrowsValidationForCategoryId()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");

        var exception = await Assert.ThrowsAsync<ValidationException>(() => CreateService(context, alice)
            .CreateAsync(new SaveTaskRequest { Title = "Task", CategoryId = Guid.NewGuid() }));

        Assert.Contains("categoryId", exception.Errors.Keys);
    }

    [Fact]
    public async Task GetAll_UsersSeeOwnAndAssignedTasks_AdminsSeeAll()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = await AddUserAsync(context, "Admin");
        var alice = await AddUserAsync(context, "Alice");
        var bob = await AddUserAsync(context, "Bob");
        await AddTaskAsync(context, "Alice's own", createdBy: alice);
        await AddTaskAsync(context, "Assigned to Alice", createdBy: admin, assignedTo: alice);
        await AddTaskAsync(context, "Bob's own", createdBy: bob);

        var aliceTasks = await CreateService(context, alice).GetAllAsync(new TaskQuery());
        var adminTasks = await CreateService(context, admin, isAdmin: true).GetAllAsync(new TaskQuery());

        Assert.Equal(2, aliceTasks.TotalCount);
        Assert.DoesNotContain(aliceTasks.Items, task => task.Title == "Bob's own");
        Assert.Equal(3, adminTasks.TotalCount);
    }

    [Fact]
    public async Task GetById_ForAnotherUsersTask_ThrowsNotFound()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var bob = await AddUserAsync(context, "Bob");
        var bobsTask = await AddTaskAsync(context, "Bob's own", createdBy: bob);

        await Assert.ThrowsAsync<NotFoundException>(() => CreateService(context, alice).GetByIdAsync(bobsTask.Id));
    }

    [Fact]
    public async Task GetAll_CombinesFilters_AndPages()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = await AddUserAsync(context, "Admin");
        var work = await AddCategoryAsync(context, "Work");
        await AddTaskAsync(context, "Quarterly report", createdBy: admin, categoryId: work.Id, priority: Priority.High, status: TaskItemStatus.InProgress);
        await AddTaskAsync(context, "Monthly report", createdBy: admin, categoryId: work.Id, priority: Priority.Low, status: TaskItemStatus.InProgress);
        await AddTaskAsync(context, "Quarterly review", createdBy: admin, priority: Priority.High, status: TaskItemStatus.InProgress);
        await AddTaskAsync(context, "Quarterly budget", createdBy: admin, categoryId: work.Id, priority: Priority.High, status: TaskItemStatus.Pending);
        var service = CreateService(context, admin, isAdmin: true);

        var result = await service.GetAllAsync(new TaskQuery
        {
            Status = TaskItemStatus.InProgress,
            Priority = Priority.High,
            CategoryId = work.Id,
            Search = "REPORT",
        });
        var page = await service.GetAllAsync(new TaskQuery { Page = 2, PageSize = 3 });

        Assert.Equal("Quarterly report", Assert.Single(result.Items).Title);
        Assert.Equal(4, page.TotalCount);
        Assert.Single(page.Items);
    }

    [Fact]
    public async Task Delete_ByCreator_SoftDeletesTask()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var task = await AddTaskAsync(context, "Alice's own", createdBy: alice);

        await CreateService(context, alice).DeleteAsync(task.Id);

        context.ChangeTracker.Clear();
        Assert.Empty(await context.TaskItems.ToListAsync());
        Assert.True((await context.TaskItems.IgnoreQueryFilters().SingleAsync()).IsDeleted);
    }

    [Fact]
    public async Task Delete_ByAssigneeWhoIsNotCreator_ThrowsForbidden()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = await AddUserAsync(context, "Admin");
        var alice = await AddUserAsync(context, "Alice");
        var task = await AddTaskAsync(context, "Assigned to Alice", createdBy: admin, assignedTo: alice);

        await Assert.ThrowsAsync<ForbiddenException>(() => CreateService(context, alice).DeleteAsync(task.Id));
    }

    [Fact]
    public async Task UpdateStatus_ChangesOnlyTheStatus()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var task = await AddTaskAsync(context, "Alice's own", createdBy: alice);

        var updated = await CreateService(context, alice)
            .UpdateStatusAsync(task.Id, new UpdateTaskStatusRequest { Status = TaskItemStatus.Completed });

        Assert.Equal(TaskItemStatus.Completed, updated.Status);
        Assert.Equal("Alice's own", updated.Title);
    }

    // Decision: tasks of a deleted user stay assigned to them until an admin reassigns them.
    [Fact]
    public async Task Update_ByAdmin_WhenAssigneeWasSoftDeleted_KeepsAssigneeWithoutName()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = await AddUserAsync(context, "Admin");
        var bob = await AddUserAsync(context, "Bob");
        var task = await AddTaskAsync(context, "Bob's task", createdBy: admin, assignedTo: bob);
        context.Users.Remove(bob);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        var updated = await CreateService(context, admin, isAdmin: true).UpdateAsync(task.Id, new SaveTaskRequest
        {
            Title = "Bob's task, edited",
            AssignedToId = bob.Id,
        });

        Assert.Equal("Bob's task, edited", updated.Title);
        Assert.Equal(bob.Id, updated.AssignedToId);
        Assert.Null(updated.AssignedToName);
    }

    [Fact]
    public async Task Update_ByCreator_WhenAssigneeWasSoftDeleted_CannotTakeTheTask()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var bob = await AddUserAsync(context, "Bob");
        var task = await AddTaskAsync(context, "Shared task", createdBy: alice, assignedTo: bob);
        context.Users.Remove(bob);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        await Assert.ThrowsAsync<ForbiddenException>(() => CreateService(context, alice).UpdateAsync(task.Id,
            new SaveTaskRequest { Title = "Shared task", AssignedToId = alice.Id }));

        context.ChangeTracker.Clear();
        Assert.Equal(bob.Id, (await context.TaskItems.SingleAsync()).AssignedToId);
    }

    [Fact]
    public async Task Update_ByCreator_WhenAssigneeWasSoftDeleted_CanEditAndKeepTheAssignee()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var bob = await AddUserAsync(context, "Bob");
        var task = await AddTaskAsync(context, "Shared task", createdBy: alice, assignedTo: bob);
        context.Users.Remove(bob);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        var updated = await CreateService(context, alice).UpdateAsync(task.Id,
            new SaveTaskRequest { Title = "Shared task, edited" });

        Assert.Equal("Shared task, edited", updated.Title);
        Assert.Equal(bob.Id, updated.AssignedToId);
    }

    [Fact]
    public async Task Update_ByCreator_WhenAssigneeIsActive_CanTakeTheTask()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = await AddUserAsync(context, "Alice");
        var bob = await AddUserAsync(context, "Bob");
        var task = await AddTaskAsync(context, "Shared task", createdBy: alice, assignedTo: bob);
        context.ChangeTracker.Clear();

        var updated = await CreateService(context, alice).UpdateAsync(task.Id,
            new SaveTaskRequest { Title = "Shared task", AssignedToId = alice.Id });

        Assert.Equal(alice.Id, updated.AssignedToId);
    }

    private static TaskService CreateService(AppDbContext context, User user, bool isAdmin = false) =>
        new(context, TestMapper.Create(), new FakeCurrentUser(user.Id, isAdmin), NullLogger<TaskService>.Instance);

    private static async Task<User> AddUserAsync(AppDbContext context, string name)
    {
        var user = TestUsers.Create(name);
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private static async Task<Category> AddCategoryAsync(AppDbContext context, string name)
    {
        var category = new Category { Name = name };
        context.Categories.Add(category);
        await context.SaveChangesAsync();
        return category;
    }

    private static async Task<TaskItem> AddTaskAsync(
        AppDbContext context,
        string title,
        User createdBy,
        User? assignedTo = null,
        Guid? categoryId = null,
        Priority priority = Priority.Medium,
        TaskItemStatus status = TaskItemStatus.Pending)
    {
        var task = new TaskItem
        {
            Title = title,
            CreatedById = createdBy.Id,
            AssignedToId = (assignedTo ?? createdBy).Id,
            CategoryId = categoryId,
            Priority = priority,
            Status = status,
        };
        context.TaskItems.Add(task);
        await context.SaveChangesAsync();
        return task;
    }
}
