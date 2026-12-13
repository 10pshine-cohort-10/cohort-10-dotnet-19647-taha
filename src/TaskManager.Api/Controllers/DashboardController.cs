using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TaskManager.Api.Authorization;
using TaskManager.Application.Dashboard;

namespace TaskManager.Api.Controllers;

[ApiController]
[Route("api/dashboard")]
[Authorize(Policy = Policies.User)]
public sealed class DashboardController : ControllerBase
{
    private readonly IDashboardService _dashboardService;

    public DashboardController(IDashboardService dashboardService)
    {
        _dashboardService = dashboardService ?? throw new ArgumentNullException(nameof(dashboardService));
    }

    [HttpGet("stats")]
    [ProducesResponseType<TaskStatsDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStats(CancellationToken cancellationToken)
    {
        var stats = await _dashboardService.GetTaskStatsAsync(cancellationToken);
        return Ok(stats);
    }
}
