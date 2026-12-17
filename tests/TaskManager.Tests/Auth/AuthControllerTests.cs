using System.Reflection;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.Extensions.DependencyInjection;
using TaskManager.Api.Controllers;
using TaskManager.Application.Auth;

namespace TaskManager.Tests.Auth;

public sealed class AuthControllerTests
{
    [Fact]
    public async Task RegisterSuccess_ReturnsOkWithAuthResponse()
    {
        var response = CreateResponse();
        var controller = CreateController(AuthResult.Success(response));

        var result = await controller.Register(new RegisterRequest(), CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Same(response, ok.Value);
    }

    [Fact]
    public async Task LoginSuccess_ReturnsOkWithAuthResponse()
    {
        var response = CreateResponse();
        var controller = CreateController(AuthResult.Success(response));

        var result = await controller.Login(new LoginRequest(), CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Same(response, ok.Value);
    }

    [Fact]
    public async Task Register_PassesTheRequestAndTokenThroughUnchanged()
    {
        var service = new StubAuthService(AuthResult.Success(CreateResponse()));
        var controller = CreateController(service);
        var request = new RegisterRequest { Email = "ben@example.com", Password = "StrongPass1", FullName = "Ben Ortiz" };
        using var cancellation = new CancellationTokenSource();

        await controller.Register(request, cancellation.Token);

        Assert.Same(request, service.LastRegister);
        Assert.Equal(cancellation.Token, service.LastToken);
    }

    [Fact]
    public async Task Login_PassesTheRequestAndTokenThroughUnchanged()
    {
        var service = new StubAuthService(AuthResult.Success(CreateResponse()));
        var controller = CreateController(service);
        var request = new LoginRequest { Email = "ben@example.com", Password = "StrongPass1" };
        using var cancellation = new CancellationTokenSource();

        await controller.Login(request, cancellation.Token);

        Assert.Same(request, service.LastLogin);
        Assert.Equal(cancellation.Token, service.LastToken);
    }

    [Fact]
    public void Controller_IsAnonymous()
    {
        Assert.NotNull(typeof(AuthController).GetCustomAttribute<AllowAnonymousAttribute>());
    }

    [Fact]
    public void RegisterRequest_HasNoRoleProperty()
    {
        var names = typeof(RegisterRequest).GetProperties().Select(p => p.Name);

        Assert.DoesNotContain("Role", names);
        Assert.DoesNotContain("Roles", names);
    }

    [Fact]
    public async Task RegisterValidationFailure_ReturnsValidationProblemWithErrors()
    {
        var authResult = AuthResult.Fail(
            AuthFailure.Validation,
            "One or more validation errors occurred.",
            new Dictionary<string, string[]> { ["email"] = ["Email is already registered."] });
        var controller = CreateController(authResult);

        var result = await controller.Register(new RegisterRequest(), CancellationToken.None);

        var objectResult = Assert.IsAssignableFrom<ObjectResult>(result);
        var problem = Assert.IsType<ValidationProblemDetails>(objectResult.Value);
        Assert.Equal(StatusCodes.Status400BadRequest, objectResult.StatusCode);
        Assert.Equal("Email is already registered.", Assert.Single(problem.Errors["email"]));
    }

    [Theory]
    [InlineData(AuthFailure.InvalidCredentials, StatusCodes.Status401Unauthorized)]
    [InlineData(AuthFailure.LockedOut, StatusCodes.Status403Forbidden)]
    [InlineData(AuthFailure.AccountDeleted, StatusCodes.Status403Forbidden)]
    public async Task LoginFailure_ReturnsExpectedStatus(AuthFailure failure, int expectedStatus)
    {
        var controller = CreateController(AuthResult.Fail(failure, "Authentication failed."));

        var result = await controller.Login(new LoginRequest(), CancellationToken.None);

        var objectResult = Assert.IsType<ObjectResult>(result);
        Assert.Equal(expectedStatus, objectResult.StatusCode);
    }

    [Fact]
    public void RegisterRequest_RejectsRolePropertyDuringDeserialization()
    {
        const string json = "{\"email\":\"test@example.com\",\"fullName\":\"Test User\",\"password\":\"StrongPass1\",\"role\":\"Admin\"}";

        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<RegisterRequest>(json, JsonSerializerOptions.Web));
    }

    private static AuthController CreateController(AuthResult result) =>
        CreateController(new StubAuthService(result));

    private static AuthController CreateController(StubAuthService service)
    {
        var services = new ServiceCollection()
            .AddSingleton<ProblemDetailsFactory, TestProblemDetailsFactory>()
            .BuildServiceProvider();
        var httpContext = new DefaultHttpContext { RequestServices = services };
        return new AuthController(service)
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext },
        };
    }

    private static AuthResponse CreateResponse() => new(
        Guid.NewGuid(),
        "test@example.com",
        "Test User",
        ["User"],
        "test-token",
        DateTimeOffset.UtcNow.AddMinutes(60));

    private sealed class StubAuthService(AuthResult result) : IAuthService
    {
        public RegisterRequest? LastRegister { get; private set; }

        public LoginRequest? LastLogin { get; private set; }

        public CancellationToken LastToken { get; private set; }

        public Task<AuthResult> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
        {
            LastRegister = request;
            LastToken = cancellationToken;
            return Task.FromResult(result);
        }

        public Task<AuthResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
        {
            LastLogin = request;
            LastToken = cancellationToken;
            return Task.FromResult(result);
        }
    }

    private sealed class TestProblemDetailsFactory : ProblemDetailsFactory
    {
        public override ProblemDetails CreateProblemDetails(
            HttpContext httpContext,
            int? statusCode = null,
            string? title = null,
            string? type = null,
            string? detail = null,
            string? instance = null)
        {
            ArgumentNullException.ThrowIfNull(httpContext);
            return new ProblemDetails
            {
                Status = statusCode ?? StatusCodes.Status500InternalServerError,
                Title = title,
                Type = type,
                Detail = detail,
                Instance = instance,
            };
        }

        public override ValidationProblemDetails CreateValidationProblemDetails(
            HttpContext httpContext,
            ModelStateDictionary modelStateDictionary,
            int? statusCode = null,
            string? title = null,
            string? type = null,
            string? detail = null,
            string? instance = null)
        {
            ArgumentNullException.ThrowIfNull(httpContext);
            ArgumentNullException.ThrowIfNull(modelStateDictionary);

            return new ValidationProblemDetails(modelStateDictionary)
            {
                Status = statusCode ?? StatusCodes.Status400BadRequest,
                Title = title,
                Type = type,
                Detail = detail,
                Instance = instance,
            };
        }
    }
}
