using System.Diagnostics.CodeAnalysis;

namespace TaskManager.Application.Auth;

public sealed class AuthResult
{
    private AuthResult(
        bool succeeded,
        AuthResponse? response,
        AuthFailure failure,
        string? message,
        IReadOnlyDictionary<string, string[]> errors)
    {
        Succeeded = succeeded;
        Response = response;
        Failure = failure;
        Message = message;
        Errors = errors;
    }

    [MemberNotNullWhen(true, nameof(Response))]
    public bool Succeeded { get; }

    public AuthResponse? Response { get; }

    public AuthFailure Failure { get; }

    public string? Message { get; }

    public IReadOnlyDictionary<string, string[]> Errors { get; }

    public static AuthResult Success(AuthResponse response)
    {
        ArgumentNullException.ThrowIfNull(response);
        return new AuthResult(true, response, AuthFailure.None, null, new Dictionary<string, string[]>());
    }

    public static AuthResult Fail(
        AuthFailure failure,
        string message,
        IReadOnlyDictionary<string, string[]>? errors = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(message);
        if (failure == AuthFailure.None)
        {
            throw new ArgumentOutOfRangeException(nameof(failure));
        }

        return new AuthResult(
            false,
            null,
            failure,
            message,
            errors ?? new Dictionary<string, string[]>());
    }
}
