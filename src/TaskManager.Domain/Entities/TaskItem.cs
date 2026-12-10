using TaskManager.Domain.Common;

namespace TaskManager.Domain.Entities;

public class TaskItem : BaseEntity
{
    public string Title { get; set; } = string.Empty;

    public string? Description { get; set; }

    public DateTime? DueDate { get; set; }

    public Guid? CategoryId { get; set; }

    public Category? Category { get; set; }

    public Guid? AssignedToId { get; set; }

    public User? AssignedTo { get; set; }

    public Guid CreatedById { get; set; }

    public User CreatedBy { get; set; } = null!;
}