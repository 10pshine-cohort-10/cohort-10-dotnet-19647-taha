using System.ComponentModel.DataAnnotations;

namespace TaskManager.Application.Tasks;

public sealed class TaskQuery
{
    [Range(1, 10000)]
    public int Page { get; set; } = 1;

    [Range(1, 100)]
    public int PageSize { get; set; } = 20;
}
