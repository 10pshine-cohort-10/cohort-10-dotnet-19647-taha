using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TaskManager.Api.Authorization;
using TaskManager.Api.Controllers;
using TaskManager.Application.Dashboard;

namespace TaskManager.Tests.Dashboard;

public sealed class DashboardControllerTests
{
    private static readonly TaskStatsDto Sample = new(4, 2, 7);

    [Fact]
    public async Task GetStats_ReturnsTheStats()
    {
        var controller = new DashboardController(new StubDashboardService());

        var result = await controller.GetStats(CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        var stats = Assert.IsType<TaskStatsDto>(ok.Value);
        Assert.Same(Sample, stats);
        Assert.Equal(13, stats.Total);
    }

    [Fact]
    public void Controller_RequiresTheUserPolicy()
    {
        var attribute = typeof(DashboardController).GetCustomAttribute<AuthorizeAttribute>();

        Assert.Equal(Policies.User, attribute?.Policy);
    }

    private sealed class StubDashboardService : IDashboardService
    {
        public Task<TaskStatsDto> GetTaskStatsAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(Sample);
    }
}
