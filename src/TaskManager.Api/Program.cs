using Microsoft.Extensions.Hosting;
using Serilog;
using TaskManager.Api.Authorization;
using TaskManager.Api.Extensions;
using TaskManager.Application;
using TaskManager.Infrastructure;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    Log.Information("Starting TaskManager API");

    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog((context, services, configuration) => configuration
        .ReadFrom.Configuration(context.Configuration)
        .ReadFrom.Services(services));

    builder.Services.AddApplication();
    builder.Services.AddInfrastructure(builder.Configuration);
    builder.Services.AddJwtAuthentication();
    builder.Services.AddAuthorizationPolicies();
    builder.Services.AddWebAppCors(builder.Configuration);
    builder.Services.AddControllers();
    builder.Services.AddOpenApi();

    var app = builder.Build();

    await app.Services.InitialiseDatabaseAsync();

    app.UseSerilogRequestLogging();
    // Put the base's exception middleware line here if Program.cs had one.

    if (app.Environment.IsDevelopment())
    {
        app.MapOpenApi();
    }

    app.UseHttpsRedirection();
    app.UseCors(CorsExtensions.PolicyName);
    app.UseAuthentication();
    app.UseAuthorization();
    app.MapControllers();

    app.Run();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "TaskManager API terminated unexpectedly");
}
finally
{
    Log.CloseAndFlush();
}
