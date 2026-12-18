using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TaskManager.Api.Authorization;
using TaskManager.Api.Controllers;
using TaskManager.Application.Categories;

namespace TaskManager.Tests.Categories;

public sealed class CategoriesControllerTests
{
    [Fact]
    public async Task Create_ReturnsCreatedAtGetById()
    {
        var category = new CategoryDto { Id = Guid.NewGuid(), Name = "Work" };
        var controller = new CategoriesController(new StubCategoryService(category));

        var result = await controller.Create(new SaveCategoryRequest { Name = "Work" }, CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(result);
        Assert.Equal(nameof(CategoriesController.GetById), created.ActionName);
        Assert.Equal(category.Id, created.RouteValues?["id"]);
        Assert.Same(category, created.Value);
    }

    [Fact]
    public async Task Delete_ReturnsNoContent()
    {
        var service = new StubCategoryService(new CategoryDto());
        var controller = new CategoriesController(service);
        var id = Guid.NewGuid();

        var result = await controller.Delete(id, CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        Assert.Equal(id, service.DeletedId);
    }

    [Theory]
    [InlineData(nameof(CategoriesController.Create))]
    [InlineData(nameof(CategoriesController.Update))]
    [InlineData(nameof(CategoriesController.Delete))]
    public void WriteActions_RequireAdminPolicy(string actionName)
    {
        var action = typeof(CategoriesController).GetMethod(actionName)!;

        var authorize = action.GetCustomAttribute<AuthorizeAttribute>();

        Assert.Equal(Policies.Admin, authorize?.Policy);
    }

    [Theory]
    [InlineData(nameof(CategoriesController.GetAll))]
    [InlineData(nameof(CategoriesController.GetById))]
    public void ReadActions_UseControllerUserPolicy(string actionName)
    {
        var action = typeof(CategoriesController).GetMethod(actionName)!;

        Assert.Null(action.GetCustomAttribute<AuthorizeAttribute>());
        Assert.Equal(Policies.User, typeof(CategoriesController).GetCustomAttribute<AuthorizeAttribute>()?.Policy);
    }

    private sealed class StubCategoryService : ICategoryService
    {
        private readonly CategoryDto _category;

        public StubCategoryService(CategoryDto category)
        {
            _category = category;
        }

        public Guid? DeletedId { get; private set; }

        public Task<IReadOnlyList<CategoryDto>> GetAllAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<CategoryDto>>([_category]);

        public Task<CategoryDto> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
            Task.FromResult(_category);

        public Task<CategoryDto> CreateAsync(SaveCategoryRequest request, CancellationToken cancellationToken = default) =>
            Task.FromResult(_category);

        public Task<CategoryDto> UpdateAsync(Guid id, SaveCategoryRequest request, CancellationToken cancellationToken = default) =>
            Task.FromResult(_category);

        public Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
        {
            DeletedId = id;
            return Task.CompletedTask;
        }
    }
}
