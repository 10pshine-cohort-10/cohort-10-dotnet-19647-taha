using AutoMapper;
using AutoMapper.QueryableExtensions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TaskManager.Application.Common;
using TaskManager.Application.Tasks;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Enums;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Services;

public sealed class TaskService : ITaskService
{
    private readonly AppDbContext _context;
    private readonly IMapper _mapper;
    private readonly ICurrentUser _currentUser;
    private readonly ILogger<TaskService> _logger;

    public TaskService(AppDbContext context, IMapper mapper, ICurrentUser currentUser, ILogger<TaskService> logger)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _mapper = mapper ?? throw new ArgumentNullException(nameof(mapper));
        _currentUser = currentUser ?? throw new ArgumentNullException(nameof(currentUser));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task<PagedResult<TaskDto>> GetAllAsync(TaskQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        var tasks = ApplyFilters(_context.TaskItems.AsNoTracking().VisibleTo(_currentUser), query);
        var totalCount = await tasks.CountAsync(cancellationToken);

        // Due date first with undated tasks last, then newest; Id keeps paging stable.
        var items = await tasks
            .OrderBy(task => task.DueDate == null)
            .ThenBy(task => task.DueDate)
            .ThenByDescending(task => task.CreatedAt)
            .ThenBy(task => task.Id)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .ProjectTo<TaskDto>(_mapper.ConfigurationProvider)
            .ToListAsync(cancellationToken);

        return new PagedResult<TaskDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<TaskDto> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        // Someone else's task is reported as missing, not forbidden, so ids don't leak.
        var task = await _context.TaskItems
            .AsNoTracking()
            .VisibleTo(_currentUser)
            .Where(candidate => candidate.Id == id)
            .ProjectTo<TaskDto>(_mapper.ConfigurationProvider)
            .SingleOrDefaultAsync(cancellationToken);

        return task ?? throw new NotFoundException("Task", id);
    }

    public async Task<TaskDto> CreateAsync(SaveTaskRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var categoryId = NormalizeId(request.CategoryId);
        var assigneeId = NormalizeId(request.AssignedToId) ?? _currentUser.UserId;
        EnsureCanAssign(assigneeId, currentAssigneeId: null);

        // Held until the task is saved, so the category can't be deleted in between.
        await using var categoryLock = await CategoryLock.AcquireAsync(_context, categoryId, cancellationToken);
        await EnsureCategoryExistsAsync(categoryId, cancellationToken);
        await EnsureAssigneeExistsAsync(assigneeId, cancellationToken);

        var task = _mapper.Map<TaskItem>(request);
        task.CategoryId = categoryId;
        task.AssignedToId = assigneeId;
        task.CreatedById = _currentUser.UserId;

        _context.TaskItems.Add(task);
        await _context.SaveChangesAsync(cancellationToken);
        if (categoryLock is not null)
        {
            await categoryLock.CommitAsync(cancellationToken);
        }

        _logger.LogInformation("Task {TaskId} created by {UserId} and assigned to {AssigneeId}",
            task.Id, _currentUser.UserId, task.AssignedToId);
        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<TaskDto> UpdateAsync(Guid id, SaveTaskRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var task = await FindTaskAsync(id, cancellationToken);
        var categoryId = NormalizeId(request.CategoryId);
        var assigneeId = NormalizeId(request.AssignedToId) ?? task.AssignedToId;
        EnsureCanAssign(assigneeId, task.AssignedToId);
        await EnsureDeletedAssigneeIsKeptAsync(task, assigneeId, cancellationToken);

        // Held until the task is saved, so the category can't be deleted in between.
        await using var categoryLock = await CategoryLock.AcquireAsync(_context, categoryId, cancellationToken);
        await EnsureCategoryExistsAsync(categoryId, cancellationToken);

        // Only a new assignee is checked, so tasks of a soft-deleted assignee stay editable.
        if (assigneeId != task.AssignedToId)
        {
            await EnsureAssigneeExistsAsync(assigneeId, cancellationToken);
        }

        var previousAssigneeId = task.AssignedToId;
        var previousStatus = task.Status;
        _mapper.Map(request, task);
        task.CategoryId = categoryId;
        task.AssignedToId = assigneeId;
        await _context.SaveChangesAsync(cancellationToken);
        if (categoryLock is not null)
        {
            await categoryLock.CommitAsync(cancellationToken);
        }

        _logger.LogInformation("Task {TaskId} updated by {UserId}", task.Id, _currentUser.UserId);
        if (previousAssigneeId != task.AssignedToId)
        {
            _logger.LogInformation("Task {TaskId} reassigned from {PreviousAssigneeId} to {AssigneeId} by {UserId}",
                task.Id, previousAssigneeId, task.AssignedToId, _currentUser.UserId);
        }

        LogStatusChange(task, previousStatus);
        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<TaskDto> UpdateStatusAsync(Guid id, UpdateTaskStatusRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (request.Status is not { } status)
        {
            throw new ValidationException(new Dictionary<string, string[]>
            {
                ["status"] = ["Status is required."],
            });
        }

        var task = await FindTaskAsync(id, cancellationToken);
        var previousStatus = task.Status;
        task.Status = status;
        await _context.SaveChangesAsync(cancellationToken);

        LogStatusChange(task, previousStatus);
        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var task = await FindTaskAsync(id, cancellationToken);

        // Assignees can see and update a task, but only its creator or an admin can delete it.
        if (!_currentUser.IsAdmin && task.CreatedById != _currentUser.UserId)
        {
            _logger.LogWarning("User {UserId} tried to delete task {TaskId} created by {CreatorId}",
                _currentUser.UserId, task.Id, task.CreatedById);
            throw new ForbiddenException("Only the task's creator or an admin can delete it.");
        }

        _context.TaskItems.Remove(task);
        await _context.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Task {TaskId} deleted by {UserId}", task.Id, _currentUser.UserId);
    }

    private static IQueryable<TaskItem> ApplyFilters(IQueryable<TaskItem> tasks, TaskQuery query)
    {
        if (query.Status is { } status)
        {
            tasks = tasks.Where(task => task.Status == status);
        }

        if (query.Priority is { } priority)
        {
            tasks = tasks.Where(task => task.Priority == priority);
        }

        if (query.CategoryId is { } categoryId)
        {
            tasks = tasks.Where(task => task.CategoryId == categoryId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            // Upper-cased so InMemory tests match SQL Server's case-insensitive collation.
            var term = query.Search.Trim().ToUpperInvariant();
            // ToUpper and Contains run in SQL (UPPER, LIKE); the culture and StringComparison overloads have no translation.
#pragma warning disable CA1304, CA1311, CA1862
            tasks = tasks.Where(task =>
                task.Title.ToUpper().Contains(term)
                || (task.Description != null && task.Description.ToUpper().Contains(term)));
#pragma warning restore CA1304, CA1311, CA1862
        }

        return tasks;
    }

    private static Guid? NormalizeId(Guid? id) => id == Guid.Empty ? null : id;

    private void EnsureCanAssign(Guid? assigneeId, Guid? currentAssigneeId)
    {
        if (_currentUser.IsAdmin || assigneeId == _currentUser.UserId || assigneeId == currentAssigneeId)
        {
            return;
        }

        _logger.LogWarning("User {UserId} tried to assign a task to {AssigneeId} without admin rights",
            _currentUser.UserId, assigneeId);
        throw new ForbiddenException("Only admins can assign tasks to other users.");
    }

    // A deleted assignee stays on the task until an admin reassigns it; nobody else may replace them,
    // not even with themselves.
    private async Task EnsureDeletedAssigneeIsKeptAsync(TaskItem task, Guid? assigneeId, CancellationToken cancellationToken)
    {
        if (_currentUser.IsAdmin || task.AssignedToId is not { } currentAssigneeId || assigneeId == currentAssigneeId)
        {
            return;
        }

        var currentAssigneeIsDeleted = await _context.Users
            .IgnoreQueryFilters()
            .AnyAsync(user => user.Id == currentAssigneeId && user.IsDeleted, cancellationToken);
        if (!currentAssigneeIsDeleted)
        {
            return;
        }

        _logger.LogWarning("User {UserId} tried to reassign task {TaskId} from deleted user {AssigneeId}",
            _currentUser.UserId, task.Id, currentAssigneeId);
        throw new ForbiddenException("Only an admin can reassign a task whose assignee was deleted.");
    }

    private void LogStatusChange(TaskItem task, TaskItemStatus previousStatus)
    {
        if (previousStatus != task.Status)
        {
            _logger.LogInformation("Task {TaskId} status changed from {PreviousStatus} to {Status} by {UserId}",
                task.Id, previousStatus, task.Status, _currentUser.UserId);
        }
    }

    private async Task EnsureCategoryExistsAsync(Guid? categoryId, CancellationToken cancellationToken)
    {
        if (categoryId is null || await _context.Categories.AnyAsync(category => category.Id == categoryId, cancellationToken))
        {
            return;
        }

        throw new ValidationException(new Dictionary<string, string[]>
        {
            ["categoryId"] = ["The selected category does not exist."],
        });
    }

    private async Task EnsureAssigneeExistsAsync(Guid? assigneeId, CancellationToken cancellationToken)
    {
        if (assigneeId is null || await _context.Users.AnyAsync(user => user.Id == assigneeId, cancellationToken))
        {
            return;
        }

        throw new ValidationException(new Dictionary<string, string[]>
        {
            ["assignedToId"] = ["The selected user does not exist."],
        });
    }

    private async Task<TaskItem> FindTaskAsync(Guid id, CancellationToken cancellationToken)
    {
        return await _context.TaskItems
            .VisibleTo(_currentUser)
            .SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken)
            ?? throw new NotFoundException("Task", id);
    }
}
