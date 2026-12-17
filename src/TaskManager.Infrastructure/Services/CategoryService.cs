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
    private const int MinNameLength = 2;
    private const int MaxNameLength = 100;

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

        var name = NormalizeName(request.Name);
        await EnsureNameIsUniqueAsync(name, excludeId: null, cancellationToken);

        var category = _mapper.Map<Category>(request);
        _context.Categories.Add(category);
        await SaveWithUniqueNameAsync(name, excludeId: null, cancellationToken);

        _logger.LogInformation("Category {CategoryId} created with name {CategoryName}", category.Id, category.Name);
        return _mapper.Map<CategoryDto>(category);
    }

    public async Task<CategoryDto> UpdateAsync(Guid id, SaveCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var name = NormalizeName(request.Name);
        var category = await _context.Categories.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(Category), id);

        await EnsureNameIsUniqueAsync(name, excludeId: id, cancellationToken);

        _mapper.Map(request, category);
        await SaveWithUniqueNameAsync(name, excludeId: id, cancellationToken);

        _logger.LogInformation("Category {CategoryId} updated with name {CategoryName}", category.Id, category.Name);
        return _mapper.Map<CategoryDto>(category);
    }

    public async Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        // Waits for task writes that are linking this category, so their tasks are unlinked below too.
        await using var categoryLock = await CategoryLock.AcquireAsync(_context, id, cancellationToken);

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
        if (categoryLock is not null)
        {
            await categoryLock.CommitAsync(cancellationToken);
        }

        _logger.LogInformation("Category {CategoryId} deleted; {AffectedTaskCount} tasks unlinked", category.Id, affectedTasks);
    }

    // The request's length check runs on the raw value, so "  A  " passes it; check the saved form too.
    private static string NormalizeName(string? name)
    {
        var trimmed = (name ?? string.Empty).Trim();
        if (trimmed.Length is >= MinNameLength and <= MaxNameLength)
        {
            return trimmed;
        }

        throw new ValidationException(new Dictionary<string, string[]>
        {
            ["name"] = [$"Name must be between {MinNameLength} and {MaxNameLength} characters, not counting spaces at the ends."],
        });
    }

    private async Task EnsureNameIsUniqueAsync(string name, Guid? excludeId, CancellationToken cancellationToken)
    {
        if (await NameIsTakenAsync(name, excludeId, cancellationToken))
        {
            throw DuplicateNameException();
        }
    }

    // Two requests can both pass EnsureNameIsUniqueAsync; the unique index then rejects the second save.
    // Report that as the usual name error instead of a 500, and let every other failure through.
    private async Task SaveWithUniqueNameAsync(string name, Guid? excludeId, CancellationToken cancellationToken)
    {
        try
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception is not DbUpdateConcurrencyException)
        {
            if (!await NameIsTakenAsync(name, excludeId, cancellationToken))
            {
                throw;
            }

            _logger.LogWarning(exception, "Category name {CategoryName} was taken by a concurrent request", name);
            throw DuplicateNameException();
        }
    }

    private Task<bool> NameIsTakenAsync(string name, Guid? excludeId, CancellationToken cancellationToken)
    {
        // Compare upper-cased so InMemory tests match SQL Server's case-insensitive collation.
        var normalizedName = name.ToUpperInvariant();

        // ToUpper runs in SQL (UPPER); the culture and StringComparison overloads have no translation.
#pragma warning disable CA1304, CA1311, CA1862
        return _context.Categories.AnyAsync(
            category => category.Name.ToUpper() == normalizedName && category.Id != excludeId,
            cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862
    }

    private static ValidationException DuplicateNameException() =>
        new(new Dictionary<string, string[]>
        {
            ["name"] = ["A category with this name already exists."],
        });
}
