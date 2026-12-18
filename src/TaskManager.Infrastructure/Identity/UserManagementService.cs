using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TaskManager.Application.Common;
using TaskManager.Application.Users;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Identity;

public sealed class UserManagementService : IUserManagementService
{
    private readonly AppDbContext _context;
    private readonly ICurrentUser _currentUser;
    private readonly ILogger<UserManagementService> _logger;

    public UserManagementService(AppDbContext context, ICurrentUser currentUser, ILogger<UserManagementService> logger)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _currentUser = currentUser ?? throw new ArgumentNullException(nameof(currentUser));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task<IReadOnlyList<UserSummaryDto>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        var users = await _context.Users
            .AsNoTracking()
            .OrderBy(user => user.FullName)
            .ThenBy(user => user.Email)
            .Select(user => new { user.Id, user.Email, user.FullName, user.CreatedAt })
            .ToListAsync(cancellationToken);

        // One join for every user's roles instead of a GetRolesAsync call per user.
        var userRoles = await (
                from userRole in _context.UserRoles
                join role in _context.Roles on userRole.RoleId equals role.Id
                select new { userRole.UserId, role.Name })
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var rolesByUser = userRoles
            .Where(userRole => userRole.Name is not null)
            .ToLookup(userRole => userRole.UserId, userRole => userRole.Name!);

        return users
            .Select(user => new UserSummaryDto(
                user.Id,
                user.Email ?? string.Empty,
                user.FullName,
                rolesByUser[user.Id].Order(StringComparer.Ordinal).ToArray(),
                user.CreatedAt))
            .ToList();
    }

    public async Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        // Stops the last admin from locking everyone out by deleting themselves.
        if (id == _currentUser.UserId)
        {
            _logger.LogWarning("Admin {AdminId} tried to delete their own account", _currentUser.UserId);
            throw new ValidationException("You can't delete your own account.");
        }

        var user = await _context.Users.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(User), id);

        _context.Users.Remove(user);
        await _context.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("User {UserId} deleted by admin {AdminId}", user.Id, _currentUser.UserId);
    }
}
