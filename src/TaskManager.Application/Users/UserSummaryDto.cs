namespace TaskManager.Application.Users;

public sealed record UserSummaryDto(
    Guid Id,
    string Email,
    string FullName,
    IReadOnlyList<string> Roles,
    DateTime CreatedAt);
