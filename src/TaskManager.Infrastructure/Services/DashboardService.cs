using Microsoft.EntityFrameworkCore;
using TaskManager.Application.Common;
using TaskManager.Application.Dashboard;
using TaskManager.Domain.Enums;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Services;

public sealed class DashboardService : IDashboardService
{
    private readonly AppDbContext _context;
    private readonly ICurrentUser _currentUser;

    public DashboardService(AppDbContext context, ICurrentUser currentUser)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _currentUser = currentUser ?? throw new ArgumentNullException(nameof(currentUser));
    }

    public async Task<TaskStatsDto> GetTaskStatsAsync(CancellationToken cancellationToken = default)
    {
        var counts = await _context.TaskItems
            .AsNoTracking()
            .VisibleTo(_currentUser)
            .GroupBy(task => task.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .ToDictionaryAsync(entry => entry.Status, entry => entry.Count, cancellationToken);

        // Statuses with no tasks are missing from the grouping, so they count as zero.
        return new TaskStatsDto(
            counts.GetValueOrDefault(TaskItemStatus.Pending),
            counts.GetValueOrDefault(TaskItemStatus.InProgress),
            counts.GetValueOrDefault(TaskItemStatus.Completed));
    }
}
