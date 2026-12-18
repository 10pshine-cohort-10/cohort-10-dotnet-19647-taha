using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TaskManager.Domain.Constants;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Identity;
using TaskManager.Infrastructure.Persistence;
using TaskManager.Tests.TestSupport;

namespace TaskManager.Tests.Users;

public sealed class UserManagementServiceTests
{
    [Fact]
    public async Task GetAll_ListsActiveUsersWithRoles_AndExcludesDeletedUsers()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = TestUsers.Create("Admin");
        var alice = TestUsers.Create("Alice");
        var deleted = TestUsers.Create("Deleted");
        deleted.IsDeleted = true;
        var adminRole = new IdentityRole<Guid> { Id = Guid.NewGuid(), Name = Roles.Admin };
        var userRole = new IdentityRole<Guid> { Id = Guid.NewGuid(), Name = Roles.User };
        context.AddRange(admin, alice, deleted, adminRole, userRole);
        context.UserRoles.AddRange(
            new IdentityUserRole<Guid> { UserId = admin.Id, RoleId = adminRole.Id },
            new IdentityUserRole<Guid> { UserId = admin.Id, RoleId = userRole.Id },
            new IdentityUserRole<Guid> { UserId = alice.Id, RoleId = userRole.Id });
        await context.SaveChangesAsync();

        var users = await CreateService(context, admin).GetAllAsync();

        Assert.Equal(["Admin", "Alice"], users.Select(user => user.FullName));
        Assert.Equal([Roles.Admin, Roles.User], users[0].Roles);
        Assert.Equal([Roles.User], users[1].Roles);
        Assert.Equal("alice@example.com", users[1].Email);
    }

    [Fact]
    public async Task Delete_SoftDeletesUser_AndKeepsTheirAssignedTasks()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = TestUsers.Create("Admin");
        var alice = TestUsers.Create("Alice");
        context.Users.AddRange(admin, alice);
        context.TaskItems.Add(new TaskItem { Title = "Alice's task", CreatedById = admin.Id, AssignedToId = alice.Id });
        await context.SaveChangesAsync();

        await CreateService(context, admin).DeleteAsync(alice.Id);

        context.ChangeTracker.Clear();
        Assert.True((await context.Users.IgnoreQueryFilters().SingleAsync(user => user.Id == alice.Id)).IsDeleted);
        Assert.DoesNotContain(await context.Users.ToListAsync(), user => user.Id == alice.Id);
        Assert.Equal(alice.Id, (await context.TaskItems.SingleAsync()).AssignedToId);
    }

    [Fact]
    public async Task Delete_OwnAccount_ThrowsValidation()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = TestUsers.Create("Admin");
        context.Users.Add(admin);
        await context.SaveChangesAsync();

        await Assert.ThrowsAsync<ValidationException>(() => CreateService(context, admin).DeleteAsync(admin.Id));
        Assert.False((await context.Users.SingleAsync()).IsDeleted);
    }

    [Fact]
    public async Task Delete_UnknownUser_ThrowsNotFound()
    {
        await using var context = TestDatabase.CreateContext();
        var admin = TestUsers.Create("Admin");

        await Assert.ThrowsAsync<NotFoundException>(() => CreateService(context, admin).DeleteAsync(Guid.NewGuid()));
    }

    private static UserManagementService CreateService(AppDbContext context, User admin) =>
        new(context, new FakeCurrentUser(admin.Id, isAdmin: true), NullLogger<UserManagementService>.Instance);
}
