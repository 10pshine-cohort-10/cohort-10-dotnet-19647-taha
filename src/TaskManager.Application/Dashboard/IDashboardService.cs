namespace TaskManager.Application.Dashboard;

public interface IDashboardService
{
    Task<TaskStatsDto> GetTaskStatsAsync(CancellationToken cancellationToken = default);
}
