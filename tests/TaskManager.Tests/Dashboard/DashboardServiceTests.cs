using TaskManager.Domain.Entities;
using TaskManager.Domain.Enums;
using TaskManager.Infrastructure.Persistence;
using TaskManager.Infrastructure.Services;
using TaskManager.Tests.TestSupport;

namespace TaskManager.Tests.Dashboard;

public sealed class DashboardServiceTests
{
    [Fact]
    public async Task GetTaskStats_ForUser_CountsOnlyOwnAndAssignedTasks()
    {
        await using var context = TestDatabase.CreateContext();
        var (_, alice, _) = await SeedAsync(context);

        var stats = await new DashboardService(context, new FakeCurrentUser(alice.Id)).GetTaskStatsAsync();

        Assert.Equal(1, stats.Pending);
        Assert.Equal(1, stats.InProgress);
        Assert.Equal(0, stats.Completed);
        Assert.Equal(2, stats.Total);
    }

    [Fact]
    public async Task GetTaskStats_ForAdmin_CountsAllTasks()
    {
        await using var context = TestDatabase.CreateContext();
        var (admin, _, _) = await SeedAsync(context);

        var stats = await new DashboardService(context, new FakeCurrentUser(admin.Id, isAdmin: true)).GetTaskStatsAsync();

        Assert.Equal(1, stats.Pending);
        Assert.Equal(1, stats.InProgress);
        Assert.Equal(2, stats.Completed);
        Assert.Equal(4, stats.Total);
    }

    [Fact]
    public async Task GetTaskStats_IgnoresSoftDeletedTasks()
    {
        await using var context = TestDatabase.CreateContext();
        var alice = TestUsers.Create("Alice");
        context.Users.Add(alice);
        var task = new TaskItem { Title = "Gone", CreatedById = alice.Id, AssignedToId = alice.Id };
        context.TaskItems.Add(task);
        await context.SaveChangesAsync();
        context.TaskItems.Remove(task);
        await context.SaveChangesAsync();

        var stats = await new DashboardService(context, new FakeCurrentUser(alice.Id)).GetTaskStatsAsync();

        Assert.Equal(0, stats.Total);
    }

    private static async Task<(User Admin, User Alice, User Bob)> SeedAsync(AppDbContext context)
    {
        var admin = TestUsers.Create("Admin");
        var alice = TestUsers.Create("Alice");
        var bob = TestUsers.Create("Bob");
        context.Users.AddRange(admin, alice, bob);
        context.TaskItems.AddRange(
            new TaskItem { Title = "Alice's own", CreatedById = alice.Id, AssignedToId = alice.Id, Status = TaskItemStatus.Pending },
            new TaskItem { Title = "Assigned to Alice", CreatedById = admin.Id, AssignedToId = alice.Id, Status = TaskItemStatus.InProgress },
            new TaskItem { Title = "Bob's own", CreatedById = bob.Id, AssignedToId = bob.Id, Status = TaskItemStatus.Completed },
            new TaskItem { Title = "Admin's own", CreatedById = admin.Id, AssignedToId = admin.Id, Status = TaskItemStatus.Completed });
        await context.SaveChangesAsync();
        return (admin, alice, bob);
    }
}
