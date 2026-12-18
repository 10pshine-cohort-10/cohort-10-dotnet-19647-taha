using AutoMapper;
using TaskManager.Domain.Entities;

namespace TaskManager.Application.Tasks;

public sealed class TaskMappingProfile : Profile
{
    public TaskMappingProfile()
    {
        // Null-safe: the category or assignee may be missing or soft-deleted.
        CreateMap<TaskItem, TaskDto>()
            .ForMember(dto => dto.CategoryName, options => options.MapFrom(task =>
                task.Category != null ? task.Category.Name : null))
            .ForMember(dto => dto.AssignedToName, options => options.MapFrom(task =>
                task.AssignedTo != null ? task.AssignedTo.FullName : null));

        // Validate only the request's members; ownership and audit fields are set by the service.
        CreateMap<SaveTaskRequest, TaskItem>(MemberList.Source)
            .ForMember(task => task.Title, options => options.AddTransform(title =>
                title == null ? string.Empty : title.Trim()))
            .ForMember(task => task.Description, options => options.AddTransform(description =>
                string.IsNullOrWhiteSpace(description) ? null : description.Trim()));
    }
}
