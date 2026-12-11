# Runs Time Machine's tests on Windows using Docker Desktop (no Swift or Postgres install needed).
# Usage, from the repository folder in PowerShell:
#   powershell -ExecutionPolicy Bypass -File tools\test-windows.ps1
# The iPhone app itself cannot run on Windows; see README "Testing from Windows".
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

docker version *> $null
if ($LASTEXITCODE -ne 0) { Write-Error "Docker Desktop is not running. Start it and try again." }

Write-Host "`n== 1/2 Core library tests (dates, time slider, filters, evidence labels, search, AI grounding) ==" -ForegroundColor Cyan
docker run --rm -v "${root}\Packages\TimeMachineKit:/pkg" -w /pkg swift:6.0-noble swift test
if ($LASTEXITCODE -ne 0) { Write-Error "Core tests failed." }

Write-Host "`n== 2/2 Database: schema, seed data, map queries, privacy rules (PostGIS) ==" -ForegroundColor Cyan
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
Write-Host "`nAll tests passed." -ForegroundColor Green
