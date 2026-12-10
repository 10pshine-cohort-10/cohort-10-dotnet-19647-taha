# TaskManager

Cohort 10 — .NET Fullstack (.NET+ReactJS) assignment for Taha Akhtar.

Task management app built with ASP.NET Core (.NET 10, Clean Architecture) and React.

## Structure

```
src/
  TaskManager.Api             # Web API, middleware, configuration
  TaskManager.Application     # Use cases, interfaces, DTOs
  TaskManager.Domain          # Entities, domain exceptions
  TaskManager.Infrastructure  # EF Core, SQL Server, external services
tests/
  TaskManager.Tests           # xUnit tests
```

Dependencies: Api → Application, Infrastructure · Infrastructure → Application, Domain · Application → Domain

## Prerequisites

- .NET 10 SDK
- SQL Server (local instance or Docker)

## Setup

```bash
dotnet restore
dotnet build
```

Set the connection string in `src/TaskManager.Api/appsettings.Development.json`, or keep it out of source control with user secrets:

### Configure secrets

The API needs a JWT signing key and, optionally, a seed admin password. Neither is stored in the repo, so set them with user secrets. The API will not start without `Jwt:Key`.

```powershell
dotnet user-secrets init --project src/TaskManager.Api

# Jwt:Key must be at least 32 bytes. This generates 48 random bytes, base64 encoded.
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
dotnet user-secrets set "Jwt:Key" ([Convert]::ToBase64String($bytes)) --project src/TaskManager.Api

# Password for the default admin (admin@taskmanager.local). Without it, no admin is created.
# Choose your own: at least 8 characters with an uppercase letter, a lowercase letter and a number.
dotnet user-secrets set "SeedAdmin:Password" "<your-unique-admin-password>" --project src/TaskManager.
Api--project src/TaskManager.Api
```

Then trust the dev HTTPS certificate once:

```powershell
dotnet dev-certs https --trust
```

If the API stops at startup with "JWT configuration is invalid", `Jwt:Key` is missing or shorter than 32 bytes.

```bash
dotnet user-secrets init --project src/TaskManager.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<your-connection-string>" --project src/TaskManager.Api
```

## Run

```bash
dotnet run --project src/TaskManager.Api
```

The OpenAPI document is served at `/openapi/v1.json` in Development.

## Test

```bash
dotnet test
```
