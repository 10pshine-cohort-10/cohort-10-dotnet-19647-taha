using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TaskManager.Application.Categories;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Persistence;
using TaskManager.Infrastructure.Services;
using TaskManager.Tests.TestSupport;

namespace TaskManager.Tests.Categories;

public sealed class CategoryServiceTests
{
    [Fact]
    public async Task Create_TrimsName_AndBlankDescriptionBecomesNull()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);

        var category = await service.CreateAsync(new SaveCategoryRequest { Name = "  Work  ", Description = "   " });

        Assert.Equal("Work", category.Name);
        Assert.Null(category.Description);
        Assert.Equal("Work", (await context.Categories.SingleAsync()).Name);
    }

    [Fact]
    public async Task Create_WithDuplicateName_ThrowsValidationForName()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);
        await service.CreateAsync(new SaveCategoryRequest { Name = "Work" });

        var exception = await Assert.ThrowsAsync<ValidationException>(
            () => service.CreateAsync(new SaveCategoryRequest { Name = " work " }));

        Assert.Contains("name", exception.Errors.Keys);
    }

    [Fact]
    public async Task Create_ReusesNameOfDeletedCategory()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);
        var original = await service.CreateAsync(new SaveCategoryRequest { Name = "Work" });
        await service.DeleteAsync(original.Id);

        var reused = await service.CreateAsync(new SaveCategoryRequest { Name = "Work" });

        Assert.NotEqual(original.Id, reused.Id);
        Assert.Equal("Work", Assert.Single(await service.GetAllAsync()).Name);
    }

    [Fact]
    public async Task Update_WithUnknownId_ThrowsNotFound()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);

        await Assert.ThrowsAsync<NotFoundException>(
            () => service.UpdateAsync(Guid.NewGuid(), new SaveCategoryRequest { Name = "Work" }));
    }

    [Fact]
    public async Task Create_WithNameTooShortAfterTrimming_ThrowsValidationForName()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);

        var exception = await Assert.ThrowsAsync<ValidationException>(
            () => service.CreateAsync(new SaveCategoryRequest { Name = "  A  " }));

        Assert.Contains("name", exception.Errors.Keys);
        Assert.Empty(await context.Categories.ToListAsync());
    }

    [Fact]
    public async Task Create_WithTwoCharactersInsideSpaces_SavesTrimmedName()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);

        var category = await service.CreateAsync(new SaveCategoryRequest { Name = " AB " });

        Assert.Equal("AB", category.Name);
    }

    [Fact]
    public async Task Update_WithNameTooShortAfterTrimming_ThrowsValidationAndKeepsName()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);
        var category = await service.CreateAsync(new SaveCategoryRequest { Name = "Work" });

        var exception = await Assert.ThrowsAsync<ValidationException>(
            () => service.UpdateAsync(category.Id, new SaveCategoryRequest { Name = "  A  " }));

        Assert.Contains("name", exception.Errors.Keys);
        Assert.Equal("Work", (await context.Categories.AsNoTracking().SingleAsync()).Name);
    }

    [Fact]
    public async Task Update_KeepingItsOwnName_Succeeds()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);
        var category = await service.CreateAsync(new SaveCategoryRequest { Name = "Work" });

        var updated = await service.UpdateAsync(category.Id, new SaveCategoryRequest { Name = "Work", Description = "Office" });

        Assert.Equal("Office", updated.Description);
    }

    [Fact]
    public async Task Delete_SoftDeletesCategory_AndUnlinksItsTasks()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);
        var creator = TestUsers.Create("Owner");
        context.Users.Add(creator);
        var category = await service.CreateAsync(new SaveCategoryRequest { Name = "Work" });
        context.TaskItems.AddRange(
            new TaskItem { Title = "First", CategoryId = category.Id, CreatedById = creator.Id },
            new TaskItem { Title = "Second", CategoryId = category.Id, CreatedById = creator.Id });
        await context.SaveChangesAsync();

        await service.DeleteAsync(category.Id);

        context.ChangeTracker.Clear();
        var stored = await context.Categories.IgnoreQueryFilters().SingleAsync();
        Assert.True(stored.IsDeleted);
        Assert.Empty(await context.Categories.ToListAsync());
        Assert.All(await context.TaskItems.ToListAsync(), task => Assert.Null(task.CategoryId));
    }

    [Fact]
    public async Task Delete_WithUnknownId_ThrowsNotFound()
    {
        await using var context = TestDatabase.CreateContext();
        var service = CreateService(context);

        await Assert.ThrowsAsync<NotFoundException>(() => service.DeleteAsync(Guid.NewGuid()));
    }

    private static CategoryService CreateService(AppDbContext context) =>
        new(context, TestMapper.Create(), NullLogger<CategoryService>.Instance);
}
