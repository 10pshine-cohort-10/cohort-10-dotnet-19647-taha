namespace TaskManager.Application.Users;

public sealed record UserProfileDto(
    Guid Id,
    string Email,
    string FullName,
    IReadOnlyList<string> Roles,
    DateTime CreatedAt);
