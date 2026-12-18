using AutoMapper;
using TaskManager.Domain.Entities;

namespace TaskManager.Application.Categories;

public sealed class CategoryMappingProfile : Profile
{
    public CategoryMappingProfile()
    {
        CreateMap<Category, CategoryDto>();

        // Validate only the request's members; audit and soft-delete fields belong to the entity.
        CreateMap<SaveCategoryRequest, Category>(MemberList.Source)
            .ForMember(category => category.Name, options => options.AddTransform(name =>
                name == null ? string.Empty : name.Trim()))
            .ForMember(category => category.Description, options => options.AddTransform(description =>
                string.IsNullOrWhiteSpace(description) ? null : description.Trim()));
    }
}
