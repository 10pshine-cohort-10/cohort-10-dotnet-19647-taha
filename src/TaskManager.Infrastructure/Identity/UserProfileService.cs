using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TaskManager.Application.Users;
using TaskManager.Domain.Entities;

namespace TaskManager.Infrastructure.Identity;

public sealed class UserProfileService : IUserProfileService
{
    private readonly UserManager<User> _userManager;

    public UserProfileService(UserManager<User> userManager)
    {
        _userManager = userManager ?? throw new ArgumentNullException(nameof(userManager));
    }

    public async Task<UserProfileDto?> GetProfileAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            throw new ArgumentException("User ID cannot be empty.", nameof(userId));
        }

        cancellationToken.ThrowIfCancellationRequested();
        var user = await _userManager.Users
            .SingleOrDefaultAsync(candidate => candidate.Id == userId, cancellationToken);

        if (user is null)
        {
            return null;
        }

        var roles = await _userManager.GetRolesAsync(user);
        return new UserProfileDto(
            user.Id,
            user.Email ?? string.Empty,
            user.FullName,
            roles.ToArray(),
            user.CreatedAt);
    }
}
