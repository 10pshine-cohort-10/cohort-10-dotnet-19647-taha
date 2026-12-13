using TaskManager.Application.Auth;
using TaskManager.Application.Common;
using TaskManager.Domain.Constants;

namespace TaskManager.Api.Services;

public sealed class HttpCurrentUser : ICurrentUser
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public HttpCurrentUser(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor ?? throw new ArgumentNullException(nameof(httpContextAccessor));
    }

    public Guid UserId
    {
        get
        {
            var subject = _httpContextAccessor.HttpContext?.User.FindFirst(AuthClaimTypes.Subject)?.Value;

            // [Authorize] guarantees a valid token, so a missing subject is a server bug.
            return Guid.TryParse(subject, out var userId) && userId != Guid.Empty
                ? userId
                : throw new InvalidOperationException("The current request has no authenticated user id.");
        }
    }

    public bool IsAdmin => _httpContextAccessor.HttpContext?.User.IsInRole(Roles.Admin) ?? false;
}
