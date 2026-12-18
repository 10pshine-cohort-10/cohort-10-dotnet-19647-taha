namespace TaskManager.Application.Dashboard;

public sealed record TaskStatsDto(int Pending, int InProgress, int Completed)
{
    public int Total => Pending + InProgress + Completed;
}
