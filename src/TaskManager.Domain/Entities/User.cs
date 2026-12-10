using Microsoft.AspNetCore.Identity;
using TaskManager.Domain.Common;

namespace TaskManager.Domain.Entities;

public class User : IdentityUser<Guid>, IAuditable, ISoftDeletable
{
    public string FullName { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public bool IsDeleted { get; set; }

    public DateTime? DeletedAt { get; set; }

    public ICollection<TaskItem> AssignedTasks { get; set; } = new List<TaskItem>();

    public ICollection<TaskItem> CreatedTasks { get; set; } = new List<TaskItem>();
}