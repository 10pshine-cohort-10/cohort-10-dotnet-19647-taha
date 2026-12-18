using System.ComponentModel.DataAnnotations;
using TaskManager.Domain.Enums;

namespace TaskManager.Application.Tasks;

public sealed class TaskQuery
{
    [Range(1, 10000)]
    public int Page { get; set; } = 1;

    [Range(1, 100)]
    public int PageSize { get; set; } = 20;

    [EnumDataType(typeof(TaskItemStatus))]
    public TaskItemStatus? Status { get; set; }

    [EnumDataType(typeof(Priority))]
    public Priority? Priority { get; set; }

    public Guid? CategoryId { get; set; }

    // Matches the title or description.
    [MaxLength(100)]
    public string? Search { get; set; }
}
