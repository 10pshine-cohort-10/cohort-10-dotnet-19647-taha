using TaskManager.Application.Common;
using TaskManager.Domain.Entities;

namespace TaskManager.Infrastructure.Services;

internal static class TaskVisibility
{
    // Admins see every task; other users see tasks they created or are assigned to.
    public static IQueryable<TaskItem> VisibleTo(this IQueryable<TaskItem> tasks, ICurrentUser currentUser)
    {
        ArgumentNullException.ThrowIfNull(tasks);
        ArgumentNullException.ThrowIfNull(currentUser);

        if (currentUser.IsAdmin)
        {
            return tasks;
        }

        var userId = currentUser.UserId;
        return tasks.Where(task => task.CreatedById == userId || task.AssignedToId == userId);
    }
}
