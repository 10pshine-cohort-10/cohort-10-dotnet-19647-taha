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
            .ForMember(category => category.Name, options => options.MapFrom(request => request.Name.Trim()))
            .ForMember(category => category.Description, options => options.MapFrom(request =>
                string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim()));
    }
}
