using TaskManager.Domain.Common;
using TaskManager.Domain.Enums;

namespace TaskManager.Domain.Entities;

public class TaskItem : BaseEntity
{
    public string Title { get; set; } = string.Empty;

    public string? Description { get; set; }

    public TaskItemStatus Status { get; set; } = TaskItemStatus.Pending;

    public Priority Priority { get; set; } = Priority.Medium;


    public DateTime? DueDate { get; set; }

    public Guid? CategoryId { get; set; }

    public Category? Category { get; set; }

    public Guid? AssignedToId { get; set; }

    public User? AssignedTo { get; set; }

    public Guid CreatedById { get; set; }

    public User CreatedBy { get; set; } = null!;
}