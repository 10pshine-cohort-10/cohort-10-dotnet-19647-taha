using Microsoft.AspNetCore.Identity;
using TaskManager.Application.Auth;
using TaskManager.Domain.Constants;
using TaskManager.Domain.Entities;

namespace TaskManager.Infrastructure.Identity;

public sealed class AuthService : IAuthService
{
    private readonly UserManager<User> _userManager;
    private readonly ITokenService _tokenService;

    public AuthService(UserManager<User> userManager, ITokenService tokenService)
    {
        _userManager = userManager ?? throw new ArgumentNullException(nameof(userManager));
        _tokenService = tokenService ?? throw new ArgumentNullException(nameof(tokenService));
    }

    public async Task<AuthResult> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        cancellationToken.ThrowIfCancellationRequested();

        var user = new User
        {
            UserName = request.Email,
            Email = request.Email,
            FullName = request.FullName,
        };

        var createResult = await _userManager.CreateAsync(user, request.Password);
        if (!createResult.Succeeded)
        {
            var errors = createResult.Errors
                .GroupBy(error => MapIdentityErrorField(error.Code))
                .ToDictionary(
                    group => group.Key,
                    group => group.Select(error => error.Description).ToArray());

            return AuthResult.Fail(AuthFailure.Validation, "One or more validation errors occurred.", errors);
        }

        await AssignDefaultRoleAsync(user);
        return AuthResult.Success(await CreateResponseAsync(user));
    }

    public async Task<AuthResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        cancellationToken.ThrowIfCancellationRequested();

        var user = await _userManager.FindByEmailAsync(request.Email);
        if (user is null)
        {
            return AuthResult.Fail(AuthFailure.InvalidCredentials, "Invalid email or password.");
        }

        if (await _userManager.IsLockedOutAsync(user))
        {
            return AuthResult.Fail(AuthFailure.LockedOut, "This account is locked out.");
        }

        if (!await _userManager.CheckPasswordAsync(user, request.Password))
        {
            await _userManager.AccessFailedAsync(user);
            return await _userManager.IsLockedOutAsync(user)
                ? AuthResult.Fail(AuthFailure.LockedOut, "This account is locked out.")
                : AuthResult.Fail(AuthFailure.InvalidCredentials, "Invalid email or password.");
        }

        await _userManager.ResetAccessFailedCountAsync(user);
        return AuthResult.Success(await CreateResponseAsync(user));
    }

    private async Task<AuthResponse> CreateResponseAsync(User user)
    {
        var roles = await _userManager.GetRolesAsync(user);
        var accessToken = _tokenService.CreateToken(user, roles);
        return new AuthResponse(
            user.Id,
            user.Email ?? string.Empty,
            user.FullName,
            roles.ToArray(),
            accessToken.Token,
            accessToken.ExpiresAt);
    }

    private async Task AssignDefaultRoleAsync(User user)
    {
        var result = await _userManager.AddToRoleAsync(user, Roles.User);
        if (!result.Succeeded)
        {
            var errors = string.Join(", ", result.Errors.Select(error => error.Description));
            throw new InvalidOperationException($"Could not assign the User role: {errors}");
        }
    }

    private static string MapIdentityErrorField(string errorCode)
    {
        if (errorCode.StartsWith("Password", StringComparison.Ordinal))
        {
            return "password";
        }

        return errorCode switch
        {
            "DuplicateEmail" or "DuplicateUserName" or "InvalidEmail" or "InvalidUserName" => "email",
            _ => string.Empty,
        };
    }
}
