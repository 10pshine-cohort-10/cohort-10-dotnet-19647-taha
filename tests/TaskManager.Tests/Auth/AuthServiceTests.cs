using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TaskManager.Application.Auth;
using TaskManager.Domain.Constants;
using TaskManager.Domain.Entities;
using TaskManager.Infrastructure;
using TaskManager.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace TaskManager.Tests.Auth;

public sealed class AuthServiceTests
{
    [Fact]
    public async Task Register_AssignsUserRole_AndReturnsToken()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var authService = scope.ServiceProvider.GetRequiredService<IAuthService>();

        var result = await authService.RegisterAsync(CreateRegisterRequest());

        Assert.True(result.Succeeded);
        Assert.Equal("test-token", result.Response.Token);
        Assert.Contains(Roles.User, result.Response.Roles);
    }

    [Fact]
    public async Task Register_RejectsDuplicateEmail()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var authService = scope.ServiceProvider.GetRequiredService<IAuthService>();

        Assert.True((await authService.RegisterAsync(CreateRegisterRequest())).Succeeded);
        var duplicate = await authService.RegisterAsync(CreateRegisterRequest());

        Assert.False(duplicate.Succeeded);
        Assert.Equal(AuthFailure.Validation, duplicate.Failure);
        Assert.Contains("email", duplicate.Errors.Keys);
    }

    [Fact]
    public async Task Register_RejectsEmailOfDeletedUser()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var services = scope.ServiceProvider;
        var userManager = services.GetRequiredService<UserManager<User>>();
        var context = services.GetRequiredService<AppDbContext>();
        var request = CreateRegisterRequest();
        var createResult = await CreateUserAsync(userManager, request);
        Assert.True(createResult.Succeeded);
        var user = await userManager.FindByEmailAsync(request.Email);
        Assert.NotNull(user);
        context.Users.Remove(user);
        await context.SaveChangesAsync();

        var result = await services.GetRequiredService<IAuthService>().RegisterAsync(request);

        Assert.False(result.Succeeded);
        Assert.Equal("This email is already registered.", Assert.Single(result.Errors["email"]));
    }

    [Fact]
    public async Task Register_MapsWeakPasswordErrorToPasswordField()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var request = new RegisterRequest
        {
            Email = "test@example.com",
            FullName = "Test User",
            Password = "weak",
        };

        var result = await scope.ServiceProvider.GetRequiredService<IAuthService>().RegisterAsync(request);

        Assert.False(result.Succeeded);
        Assert.Equal(AuthFailure.Validation, result.Failure);
        Assert.Contains("password", result.Errors.Keys);
    }

    [Fact]
    public async Task Login_WithValidCredentialsSucceeds()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var authService = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var request = CreateRegisterRequest();
        await authService.RegisterAsync(request);

        var result = await authService.LoginAsync(new LoginRequest
        {
            Email = request.Email,
            Password = request.Password,
        });

        Assert.True(result.Succeeded);
        Assert.Equal("test-token", result.Response.Token);
    }

    [Fact]
    public async Task Login_WithWrongPasswordReturnsInvalidCredentials()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var authService = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var request = CreateRegisterRequest();
        await authService.RegisterAsync(request);

        var result = await authService.LoginAsync(new LoginRequest
        {
            Email = request.Email,
            Password = "WrongPass2",
        });

        Assert.False(result.Succeeded);
        Assert.Equal(AuthFailure.InvalidCredentials, result.Failure);
    }

    [Fact]
    public async Task Login_WithUnknownEmailReturnsInvalidCredentials()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();

        var result = await scope.ServiceProvider.GetRequiredService<IAuthService>().LoginAsync(new LoginRequest
        {
            Email = "unknown@example.com",
            Password = "StrongPass1",
        });

        Assert.False(result.Succeeded);
        Assert.Equal(AuthFailure.InvalidCredentials, result.Failure);
    }

    [Fact]
    public async Task Login_BlocksDeletedUserAfterValidatingPassword()
    {
        await using var provider = CreateProvider();
        await SeedRolesAsync(provider);
        await using var scope = provider.CreateAsyncScope();
        var services = scope.ServiceProvider;
        var request = CreateRegisterRequest();
        var authService = services.GetRequiredService<IAuthService>();
        await authService.RegisterAsync(request);

        var userManager = services.GetRequiredService<UserManager<User>>();
        var context = services.GetRequiredService<AppDbContext>();
        var user = await userManager.FindByEmailAsync(request.Email);
        Assert.NotNull(user);
        context.Users.Remove(user);
        await context.SaveChangesAsync();

        var result = await authService.LoginAsync(new LoginRequest
        {
            Email = request.Email,
            Password = request.Password,
        });

        Assert.False(result.Succeeded);
        Assert.Equal(AuthFailure.AccountDeleted, result.Failure);
    }

    private static ServiceProvider CreateProvider()
    {
        var databaseName = Guid.NewGuid().ToString();
        var services = new ServiceCollection();
        services.AddLogging();
                services.AddDbContext<AppDbContext>(options => options
            .UseInMemoryDatabase(databaseName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
        services.AddIdentityServices();
        services.AddSingleton<ITokenService, FakeTokenService>();
        return services.BuildServiceProvider();
    }

    private static async Task SeedRolesAsync(ServiceProvider provider)
    {
        await using var scope = provider.CreateAsyncScope();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        foreach (var role in Roles.All)
        {
            if (!await roleManager.RoleExistsAsync(role))
            {
                var result = await roleManager.CreateAsync(new IdentityRole<Guid>(role));
                Assert.True(result.Succeeded);
            }
        }
    }

    private static RegisterRequest CreateRegisterRequest() => new()
    {
        Email = "test@example.com",
        FullName = "Test User",
        Password = "StrongPass1",
    };

    private static Task<IdentityResult> CreateUserAsync(UserManager<User> userManager, RegisterRequest request) =>
        userManager.CreateAsync(new User
        {
            UserName = request.Email,
            Email = request.Email,
            FullName = request.FullName,
        }, request.Password);

    private sealed class FakeTokenService : ITokenService
    {
        public AccessToken CreateToken(User user, IEnumerable<string> roles)
        {
            ArgumentNullException.ThrowIfNull(user);
            ArgumentNullException.ThrowIfNull(roles);
            return new AccessToken("test-token", DateTimeOffset.UtcNow.AddMinutes(60));
        }
    }
}
