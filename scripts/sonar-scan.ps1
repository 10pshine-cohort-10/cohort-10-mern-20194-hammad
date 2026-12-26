# Runs the tests with coverage, then the SonarQube scan (Windows). Usage: npm run sonar:scan
# Needs: npm run sonar:up, and a SONAR_TOKEN user environment variable (see README.md).
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

function Invoke-Step([string]$Name, [scriptblock]$Command) {
    Write-Host "==> $Name" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) {
        Write-Host "$Name failed (exit code $LASTEXITCODE)." -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

# A token added after this terminal was opened is not in its environment yet: look it up.
if (-not $env:SONAR_TOKEN) {
    $env:SONAR_TOKEN = [Environment]::GetEnvironmentVariable('SONAR_TOKEN', 'User')
}
if (-not $env:SONAR_TOKEN) {
    Write-Host 'SONAR_TOKEN is not set. See "Code quality" in README.md.' -ForegroundColor Red
    exit 1
}

$status = $null
try {
    $status = (Invoke-RestMethod 'http://localhost:9000/api/system/status' -TimeoutSec 10).status
} catch {
    $status = $null
}
if ($status -ne 'UP') {
    Write-Host 'SonarQube is not ready. Run "npm run sonar:up" and wait a minute or two.' -ForegroundColor Red
    exit 1
}

Invoke-Step 'Tests with coverage' { npm.cmd run test:coverage }
Invoke-Step 'Prepare coverage' { node scripts/prepare-sonar-coverage.mjs }
Invoke-Step 'SonarQube scan' { docker compose -f docker-compose.sonar.yml run --rm sonar-scanner }

Write-Host 'Done: http://localhost:9000/dashboard?id=inkwell-notes' -ForegroundColor Green
