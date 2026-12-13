using TaskManager.Application.Common;

namespace TaskManager.Application.Tasks;

public interface ITaskService
{
    Task<PagedResult<TaskDto>> GetAllAsync(TaskQuery query, CancellationToken cancellationToken = default);

    Task<TaskDto> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);

    Task<TaskDto> CreateAsync(SaveTaskRequest request, CancellationToken cancellationToken = default);

    Task<TaskDto> UpdateAsync(Guid id, SaveTaskRequest request, CancellationToken cancellationToken = default);

    Task<TaskDto> UpdateStatusAsync(Guid id, UpdateTaskStatusRequest request, CancellationToken cancellationToken = default);

    Task DeleteAsync(Guid id, CancellationToken cancellationToken = default);
}
