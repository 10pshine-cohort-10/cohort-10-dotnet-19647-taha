using AutoMapper;
using AutoMapper.QueryableExtensions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TaskManager.Application.Categories;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Services;

public sealed class CategoryService : ICategoryService
{
    private readonly AppDbContext _context;
    private readonly IMapper _mapper;
    private readonly ILogger<CategoryService> _logger;

    public CategoryService(AppDbContext context, IMapper mapper, ILogger<CategoryService> logger)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _mapper = mapper ?? throw new ArgumentNullException(nameof(mapper));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task<IReadOnlyList<CategoryDto>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await _context.Categories
            .AsNoTracking()
            .OrderBy(category => category.Name)
            .ProjectTo<CategoryDto>(_mapper.ConfigurationProvider)
            .ToListAsync(cancellationToken);
    }

    public async Task<CategoryDto> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var category = await _context.Categories
            .AsNoTracking()
            .Where(candidate => candidate.Id == id)
            .ProjectTo<CategoryDto>(_mapper.ConfigurationProvider)
            .SingleOrDefaultAsync(cancellationToken);

        return category ?? throw new NotFoundException(nameof(Category), id);
    }

    public async Task<CategoryDto> CreateAsync(SaveCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        await EnsureNameIsUniqueAsync(request.Name, excludeId: null, cancellationToken);

        var category = _mapper.Map<Category>(request);
        _context.Categories.Add(category);
        await _context.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Category {CategoryId} created with name {CategoryName}", category.Id, category.Name);
        return _mapper.Map<CategoryDto>(category);
    }

    public async Task<CategoryDto> UpdateAsync(Guid id, SaveCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var category = await _context.Categories.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(Category), id);

        await EnsureNameIsUniqueAsync(request.Name, excludeId: id, cancellationToken);

        _mapper.Map(request, category);
        await _context.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Category {CategoryId} updated with name {CategoryName}", category.Id, category.Name);
        return _mapper.Map<CategoryDto>(category);
    }

    public async Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var category = await _context.Categories
            .Include(candidate => candidate.Tasks)
            .SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(Category), id);

        // Unlink tasks one by one: ExecuteUpdate is not supported by the InMemory provider used in tests.
        foreach (var task in category.Tasks)
        {
            task.CategoryId = null;
        }

        var affectedTasks = category.Tasks.Count;
        _context.Categories.Remove(category);
        await _context.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Category {CategoryId} deleted; {AffectedTaskCount} tasks unlinked", category.Id, affectedTasks);
    }

    private async Task EnsureNameIsUniqueAsync(string? name, Guid? excludeId, CancellationToken cancellationToken)
    {
        // Compare upper-cased so InMemory tests match SQL Server's case-insensitive collation.
        var normalizedName = (name ?? string.Empty).Trim().ToUpperInvariant();
        var exists = await _context.Categories.AnyAsync(
            category => category.Name.ToUpper() == normalizedName && category.Id != excludeId,
            cancellationToken);

        if (exists)
        {
            throw new ValidationException(new Dictionary<string, string[]>
            {
                ["name"] = ["A category with this name already exists."],
            });
        }
    }
}
