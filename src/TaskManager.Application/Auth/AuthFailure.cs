namespace TaskManager.Application.Auth;

public enum AuthFailure
{
    None,
    Validation,
    InvalidCredentials,
    LockedOut,
    AccountDeleted,
}
