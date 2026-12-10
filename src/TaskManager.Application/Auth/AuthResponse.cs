namespace TaskManager.Application.Auth;

public sealed record AuthResponse(
    Guid UserId,
    string Email,
    string FullName,
    IReadOnlyList<string> Roles,
    string Token,
    DateTimeOffset ExpiresAt);
