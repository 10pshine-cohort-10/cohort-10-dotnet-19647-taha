using System.ComponentModel.DataAnnotations;

namespace TaskManager.Application.Categories;

public sealed class SaveCategoryRequest
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Description { get; set; }
}
