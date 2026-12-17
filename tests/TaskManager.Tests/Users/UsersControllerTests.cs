using System.Reflection;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using TaskManager.Api.Authorization;
using TaskManager.Api.Controllers;
using TaskManager.Application.Auth;
using TaskManager.Application.Users;

namespace TaskManager.Tests.Users;

public sealed class UsersControllerTests
{
    private static readonly Guid AnaId = Guid.NewGuid();

    private static readonly UserSummaryDto Summary = new(AnaId, "ana@example.com", "Ana Diaz", ["User"], DateTime.UtcNow);

    private static readonly UserProfileDto Profile = new(AnaId, "ana@example.com", "Ana Diaz", ["User"], DateTime.UtcNow);

    [Fact]
    public async Task GetAll_ReturnsEveryUser()
    {
        var controller = CreateController(subject: null);

        var result = await controller.GetAll(CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        var users = Assert.IsAssignableFrom<IReadOnlyList<UserSummaryDto>>(ok.Value);
        Assert.Same(Summary, Assert.Single(users));
    }

    [Fact]
    public async Task Delete_PassesTheIdAndReturnsNoContent()
    {
        var management = new StubUserManagementService();
        var controller = CreateController(subject: null, management: management);

        var result = await controller.Delete(AnaId, CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        Assert.Equal(AnaId, management.DeletedId);
    }

    [Fact]
    public async Task GetMe_ReturnsTheSignedInUsersProfile()
    {
        var profiles = new StubUserProfileService(Profile);
        var controller = CreateController(AnaId.ToString(), profiles);

        var result = await controller.GetMe(CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Same(Profile, ok.Value);
        Assert.Equal(AnaId, profiles.RequestedId);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-a-guid")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public async Task GetMe_WithoutAUsableSubject_ReturnsUnauthorized(string? subject)
    {
        var profiles = new StubUserProfileService(Profile);
        var controller = CreateController(subject, profiles);

        var result = await controller.GetMe(CancellationToken.None);

        Assert.IsType<UnauthorizedResult>(result);
        Assert.Null(profiles.RequestedId);
    }

    [Fact]
    public async Task GetMe_ForAMissingProfile_ReturnsNotFound()
    {
        var controller = CreateController(AnaId.ToString(), new StubUserProfileService(profile: null));

        var result = await controller.GetMe(CancellationToken.None);

        Assert.IsType<NotFoundResult>(result);
    }

    [Theory]
    [InlineData(nameof(UsersController.GetAll))]
    [InlineData(nameof(UsersController.Delete))]
    public void AdminEndpoints_RequireTheAdminPolicy(string action)
    {
        var attribute = typeof(UsersController).GetMethod(action)!.GetCustomAttribute<AuthorizeAttribute>();

        Assert.Equal(Policies.Admin, attribute?.Policy);
    }

    [Fact]
    public void GetMe_IsOpenToAnySignedInUser()
    {
        var methodAttribute = typeof(UsersController).GetMethod(nameof(UsersController.GetMe))!
            .GetCustomAttribute<AuthorizeAttribute>();
        var classAttribute = typeof(UsersController).GetCustomAttribute<AuthorizeAttribute>();

        Assert.Null(methodAttribute);
        Assert.Equal(Policies.User, classAttribute?.Policy);
    }

    private static UsersController CreateController(
        string? subject,
        StubUserProfileService? profiles = null,
        StubUserManagementService? management = null)
    {
        var claims = subject is null ? [] : new[] { new Claim(AuthClaimTypes.Subject, subject) };
        var httpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test")) };

        return new UsersController(profiles ?? new StubUserProfileService(Profile), management ?? new StubUserManagementService())
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext },
        };
    }

    private sealed class StubUserProfileService(UserProfileDto? profile) : IUserProfileService
    {
        public Guid? RequestedId { get; private set; }

        public Task<UserProfileDto?> GetProfileAsync(Guid userId, CancellationToken cancellationToken = default)
        {
            RequestedId = userId;
            return Task.FromResult(profile);
        }
    }

    private sealed class StubUserManagementService : IUserManagementService
    {
        public Guid? DeletedId { get; private set; }

        public Task<IReadOnlyList<UserSummaryDto>> GetAllAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<UserSummaryDto>>([Summary]);

        public Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
        {
            DeletedId = id;
            return Task.CompletedTask;
        }
    }
}
