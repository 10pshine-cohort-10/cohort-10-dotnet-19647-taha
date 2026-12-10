namespace TaskManager.Application.Users;

public interface IUserProfileService
{
    Task<UserProfileDto?> GetProfileAsync(Guid userId, CancellationToken cancellationToken = default);
}
