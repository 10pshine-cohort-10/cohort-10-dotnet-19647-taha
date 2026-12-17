# Analyses the .NET solution and uploads it, with test coverage, to SonarQube.
# Run from the repository root. Pass the token with -SonarToken or set SONAR_TOKEN.
param(
    [string]$ProjectKey = "taskify-api",
    [string]$ProjectName = "Taskify API",
    [string]$SonarHostUrl = "http://localhost:9000",
    [string]$SonarToken = $env:SONAR_TOKEN
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($SonarToken)) {
    throw "No Sonar token. Pass -SonarToken or set the SONAR_TOKEN environment variable."
}

# Native commands do not stop the script on failure, so check each exit code.
function Invoke-Step([scriptblock]$Step) {
    & $Step
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed with exit code ${LASTEXITCODE}: $Step"
    }
}

# Old reports would match the wildcard below and be counted twice.
if (Test-Path artifacts/coverage) {
    Remove-Item -Recurse -Force artifacts/coverage
}

Invoke-Step { dotnet tool restore }

Invoke-Step {
    dotnet sonarscanner begin `
        /k:"$ProjectKey" `
        /n:"$ProjectName" `
        /d:sonar.host.url="$SonarHostUrl" `
        /d:sonar.token="$SonarToken" `
        /d:sonar.cs.opencover.reportsPaths="artifacts/coverage/**/coverage.opencover.xml" `
        /d:sonar.cs.vstest.reportsPaths="artifacts/coverage/**/*.trx" `
        /d:sonar.coverage.exclusions="**/Migrations/**,**/Program.cs" `
        /d:sonar.exclusions="**/Migrations/**,web/**,**/bin/**,**/obj/**"
}

# A full build between begin and end, otherwise the scanner sees no compiled code.
Invoke-Step { dotnet build TaskManager.slnx --no-incremental }

Invoke-Step {
    dotnet test TaskManager.slnx --no-build `
        --settings coverlet.runsettings `
        --collect:"XPlat Code Coverage" `
        --logger "trx" `
        --results-directory artifacts/coverage
}

Invoke-Step { dotnet sonarscanner end /d:sonar.token="$SonarToken" }
