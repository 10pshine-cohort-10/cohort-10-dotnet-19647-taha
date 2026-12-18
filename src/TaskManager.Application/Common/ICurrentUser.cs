namespace TaskManager.Application.Common;

public interface ICurrentUser
{
    Guid UserId { get; }

    bool IsAdmin { get; }
}
