using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TaskManager.Application.Users;
using TaskManager.Domain.Entities;
using TaskManager.Domain.Exceptions;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Identity;

public sealed class UserManagementService : IUserManagementService
{
    private readonly AppDbContext _context;
    private readonly ILogger<UserManagementService> _logger;

    public UserManagementService(AppDbContext context, ILogger<UserManagementService> logger)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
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
        var user = await _context.Users.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(User), id);

        _context.Users.Remove(user);
        await _context.SaveChangesAsync(cancellationToken);
    }
}
