using Microsoft.AspNetCore.Mvc;
using TaskManager.Api.Controllers;
using TaskManager.Application.Common;
using TaskManager.Application.Tasks;
using TaskManager.Domain.Enums;

namespace TaskManager.Tests.Tasks;

public sealed class TasksControllerTests
{
    [Fact]
    public async Task Create_ReturnsCreatedAtGetById()
    {
        var task = new TaskDto { Id = Guid.NewGuid(), Title = "Task" };
        var controller = new TasksController(new StubTaskService(task));

        var result = await controller.Create(new SaveTaskRequest { Title = "Task" }, CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(result);
        Assert.Equal(nameof(TasksController.GetById), created.ActionName);
        Assert.Equal(task.Id, created.RouteValues?["id"]);
        Assert.Same(task, created.Value);
    }

    [Fact]
    public async Task UpdateStatus_PassesStatusToService()
    {
        var service = new StubTaskService(new TaskDto());
        var controller = new TasksController(service);
        var id = Guid.NewGuid();

        var result = await controller.UpdateStatus(
            id,
            new UpdateTaskStatusRequest { Status = TaskItemStatus.InProgress },
            CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        Assert.Equal(id, service.StatusUpdateId);
        Assert.Equal(TaskItemStatus.InProgress, service.StatusUpdate?.Status);
    }

    [Fact]
    public async Task Delete_ReturnsNoContent()
    {
        var service = new StubTaskService(new TaskDto());
        var controller = new TasksController(service);
        var id = Guid.NewGuid();

        var result = await controller.Delete(id, CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        Assert.Equal(id, service.DeletedId);
    }

    private sealed class StubTaskService : ITaskService
    {
        private readonly TaskDto _task;

        public StubTaskService(TaskDto task)
        {
            _task = task;
        }

        public Guid? StatusUpdateId { get; private set; }

        public UpdateTaskStatusRequest? StatusUpdate { get; private set; }

        public Guid? DeletedId { get; private set; }

        public Task<PagedResult<TaskDto>> GetAllAsync(TaskQuery query, CancellationToken cancellationToken = default) =>
            Task.FromResult(new PagedResult<TaskDto>([_task], query.Page, query.PageSize, 1));

        public Task<TaskDto> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
            Task.FromResult(_task);

        public Task<TaskDto> CreateAsync(SaveTaskRequest request, CancellationToken cancellationToken = default) =>
            Task.FromResult(_task);

        public Task<TaskDto> UpdateAsync(Guid id, SaveTaskRequest request, CancellationToken cancellationToken = default) =>
            Task.FromResult(_task);

        public Task<TaskDto> UpdateStatusAsync(Guid id, UpdateTaskStatusRequest request, CancellationToken cancellationToken = default)
        {
            StatusUpdateId = id;
            StatusUpdate = request;
            return Task.FromResult(_task);
        }

        public Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
        {
            DeletedId = id;
            return Task.CompletedTask;
        }
    }
}
