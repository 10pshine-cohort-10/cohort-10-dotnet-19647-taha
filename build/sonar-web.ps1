# Analyses the React app in web/ and uploads it to SonarQube.
# Run from the repository root. Pass the token with -SonarToken or set SONAR_TOKEN.
param(
    [string]$SonarHostUrl = "http://localhost:9000",
    [string]$SonarToken = $env:SONAR_TOKEN
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($SonarToken)) {
    throw "No Sonar token. Pass -SonarToken or set the SONAR_TOKEN environment variable."
}

Push-Location web
try {
    # ESLint exits non-zero when it finds errors. The report is still written, and the
    # scan should upload those errors, so a lint failure does not stop the script.
    npm run lint:report
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "ESLint reported errors. They are in artifacts/eslint-report.json and will be uploaded."
    }
    if (-not (Test-Path artifacts/eslint-report.json)) {
        throw "ESLint did not write artifacts/eslint-report.json."
    }

    npx --yes sonarqube-scanner -Dsonar.host.url="$SonarHostUrl" -Dsonar.token="$SonarToken"
    if ($LASTEXITCODE -ne 0) {
        throw "sonarqube-scanner failed with exit code $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
