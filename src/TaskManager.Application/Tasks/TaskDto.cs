using TaskManager.Domain.Enums;

namespace TaskManager.Application.Tasks;

// No creator name: navigating CreatedBy would hide tasks whose creator was soft-deleted.
public sealed class TaskDto
{
    public Guid Id { get; init; }

    public string Title { get; init; } = string.Empty;

    public string? Description { get; init; }

    public TaskItemStatus Status { get; init; }

    public Priority Priority { get; init; }

    public DateTime? DueDate { get; init; }

    public Guid? CategoryId { get; init; }

    public string? CategoryName { get; init; }

    public Guid? AssignedToId { get; init; }

    public string? AssignedToName { get; init; }

    public Guid CreatedById { get; init; }

    public DateTime CreatedAt { get; init; }

    public DateTime? UpdatedAt { get; init; }
}
