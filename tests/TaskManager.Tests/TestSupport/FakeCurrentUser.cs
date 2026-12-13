using TaskManager.Application.Common;

namespace TaskManager.Tests.TestSupport;

internal sealed class FakeCurrentUser : ICurrentUser
{
    public FakeCurrentUser(Guid userId, bool isAdmin = false)
    {
        UserId = userId;
        IsAdmin = isAdmin;
    }

    public Guid UserId { get; }

    public bool IsAdmin { get; }
}
