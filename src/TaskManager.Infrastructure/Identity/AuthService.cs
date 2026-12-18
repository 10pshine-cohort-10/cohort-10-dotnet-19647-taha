using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using TaskManager.Application.Auth;
using TaskManager.Domain.Constants;
using TaskManager.Domain.Entities;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Infrastructure.Identity;

public sealed class AuthService : IAuthService
{
    private readonly UserManager<User> _userManager;
    private readonly ITokenService _tokenService;
    private readonly AppDbContext _context;
    private readonly ILogger<AuthService> _logger;

    public AuthService(
        UserManager<User> userManager,
        ITokenService tokenService,
        AppDbContext context,
        ILogger<AuthService> logger)
    {
        _userManager = userManager ?? throw new ArgumentNullException(nameof(userManager));
        _tokenService = tokenService ?? throw new ArgumentNullException(nameof(tokenService));
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task<AuthResult> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        cancellationToken.ThrowIfCancellationRequested();

        var existingUser = await FindByEmailIncludingDeletedAsync(request.Email, cancellationToken);
        if (existingUser?.IsDeleted == true)
        {
            _logger.LogWarning("Registration rejected for deactivated account {Email}", request.Email);
            return AuthResult.Fail(
                AuthFailure.Validation,
                "One or more validation errors occurred.",
                new Dictionary<string, string[]>
                {
                    ["email"] = ["This email is already registered."],
                });
        }

        var user = new User
        {
            UserName = request.Email,
            Email = request.Email,
            FullName = request.FullName,
        };

        // User creation and role assignment succeed or fail together.
        // Leaving this scope without CommitAsync (an early return or an exception) rolls both back.
        await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

        var createResult = await _userManager.CreateAsync(user, request.Password);
        if (!createResult.Succeeded)
        {
            _logger.LogWarning("Registration rejected for {Email} due to identity validation errors", request.Email);
            var errors = createResult.Errors
                .GroupBy(error => MapIdentityErrorField(error.Code))
                .ToDictionary(
                    group => group.Key,
                    group => group.Select(error => error.Description).ToArray());

            return AuthResult.Fail(AuthFailure.Validation, "One or more validation errors occurred.", errors);
        }

        await AssignDefaultRoleAsync(user);
        await transaction.CommitAsync(cancellationToken);

        var response = await CreateResponseAsync(user);
        _logger.LogInformation("User registered {UserId} {Email}", user.Id, request.Email);
        return AuthResult.Success(response);
    }

    public async Task<AuthResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        cancellationToken.ThrowIfCancellationRequested();

        var user = await FindByEmailIncludingDeletedAsync(request.Email, cancellationToken);
        if (user is null)
        {
            _logger.LogWarning("Login failed for unknown email {Email}", request.Email);
            return AuthResult.Fail(AuthFailure.InvalidCredentials, "Invalid email or password.");
        }

        // Lockout is checked before any password check, deactivated accounts included,
        // so every guess counts towards the limit.
        if (await _userManager.IsLockedOutAsync(user))
        {
            _logger.LogWarning("Login failed for locked out user {UserId} {Email}", user.Id, request.Email);
            return AuthResult.Fail(AuthFailure.LockedOut, "This account is locked out.");
        }

        if (!await _userManager.CheckPasswordAsync(user, request.Password))
        {
            var failedResult = await _userManager.AccessFailedAsync(user);
            if (!failedResult.Succeeded)
            {
                _logger.LogWarning("Could not record a failed login for {UserId}: {Errors}",
                    user.Id, DescribeErrors(failedResult));
            }

            if (await _userManager.IsLockedOutAsync(user))
            {
                _logger.LogWarning("Login failed for locked out user {UserId} {Email}", user.Id, request.Email);
                return AuthResult.Fail(AuthFailure.LockedOut, "This account is locked out.");
            }

            _logger.LogWarning("Login failed due to invalid credentials for {UserId} {Email}", user.Id, request.Email);
            return AuthResult.Fail(AuthFailure.InvalidCredentials, "Invalid email or password.");
        }

        if (user.IsDeleted)
        {
            _logger.LogWarning("Login rejected for deactivated user {UserId} {Email}", user.Id, request.Email);
            return AuthResult.Fail(
                AuthFailure.AccountDeleted,
                "This account has been deactivated. Contact an administrator.");
        }

        // Fails with ConcurrencyFailure when another request changed the user meanwhile,
        // for example a parallel login that locked the account or an admin deleting it.
        var resetResult = await _userManager.ResetAccessFailedCountAsync(user);
        if (!resetResult.Succeeded)
        {
            _logger.LogWarning("Login for {UserId} {Email} stopped because the user changed during sign-in: {Errors}",
                user.Id, request.Email, DescribeErrors(resetResult));
            return AuthResult.Fail(AuthFailure.InvalidCredentials, "Sign-in could not be completed. Try again.");
        }

        var authResponse = await CreateResponseAsync(user);
        _logger.LogInformation("User logged in {UserId} {Email}", user.Id, request.Email);
        return AuthResult.Success(authResponse);
    }

    private async Task<User?> FindByEmailIncludingDeletedAsync(string email, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return null;
        }

        var normalizedEmail = _userManager.NormalizeEmail(email);
        return await _userManager.Users
            .IgnoreQueryFilters()
            .SingleOrDefaultAsync(user => user.NormalizedEmail == normalizedEmail, cancellationToken);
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

    private static string DescribeErrors(IdentityResult result) =>
        string.Join(", ", result.Errors.Select(error => error.Code));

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