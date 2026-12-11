# Runs Time Machine's tests on Windows.
# Usage, from the repository folder in PowerShell:
#   powershell -ExecutionPolicy Bypass -File tools\test-windows.ps1
# Needs Node.js 22+ (https://nodejs.org). The database step also needs Docker Desktop; it is skipped
# when Docker is not running.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

node --version *> $null
if ($LASTEXITCODE -ne 0) { Write-Error "Node.js is not installed. Install the LTS version from https://nodejs.org and try again." }

Write-Host "`n== 1/3 Web app: unit tests (dates, time slider, filters, evidence labels, search, AI grounding) ==" -ForegroundColor Cyan
Push-Location (Join-Path $root "web")
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
    npm test
    if ($LASTEXITCODE -ne 0) { throw "Unit tests failed." }
    Write-Host "`n== 2/3 Web app: typecheck and production build ==" -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Build failed." }
} finally { Pop-Location }

docker version *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "`n== 3/3 Database tests skipped: Docker Desktop is not running ==" -ForegroundColor Yellow
    Write-Host "`nWeb tests passed. Preview the app with:  cd web; npm run preview" -ForegroundColor Green
    exit 0
}

Write-Host "`n== 3/3 Database: schema, seed data, map queries, privacy rules (PostGIS) ==" -ForegroundColor Cyan
$name = "timemachine-postgis-test"
docker rm -f $name *> $null
docker run -d --rm --name $name -e POSTGRES_PASSWORD=test postgis/postgis:16-3.4 | Out-Null
try {
    # The image runs a temporary server for its setup, then restarts: wait for the final one.
    for ($i = 0; $i -lt 120; $i++) {
        $logs = (docker logs $name 2>&1) -join "`n"
        if ($logs -match "PostgreSQL init process complete") {
            docker exec $name pg_isready -U postgres *> $null
            if ($LASTEXITCODE -eq 0) { break }
        }
        Start-Sleep -Seconds 1
    }
    $files = @("supabase\tests\supabase_stubs.sql", "supabase\migrations\20261211000001_initial_schema.sql",
               "supabase\seed.sql", "supabase\tests\assertions.sql")
    foreach ($f in $files) {
        # Copy, then run inside the container: avoids PowerShell re-encoding UTF-8 text (Zürich, Şehzade…).
        docker cp (Join-Path $root $f) "${name}:/tmp/step.sql" | Out-Null
        docker exec $name psql -q -t -v ON_ERROR_STOP=1 -U postgres -d postgres -f /tmp/step.sql
        if ($LASTEXITCODE -ne 0) { throw "Database step failed: $f" }
    }
} finally {
    docker stop $name *> $null
}
Write-Host "`nAll tests passed. Preview the app with:  cd web; npm run preview" -ForegroundColor Green
