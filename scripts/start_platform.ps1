# Start the Sentinel Prime platform without Docker.
# Resolves paths relative to the repository root, so it works from any checkout.

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "Sentinel Prime - starting services from $Root" -ForegroundColor Cyan

function Start-Service {
    param(
        [string]$Title,
        [string]$WorkingDirectory,
        [string]$Command,
        [int]$WaitSeconds = 4
    )
    Write-Host "Starting $Title ..." -ForegroundColor Yellow
    $cmd = "cd /d `"$WorkingDirectory`" && $Command"
    Start-Process -FilePath 'cmd.exe' `
        -ArgumentList '/k', $cmd `
        -WorkingDirectory $WorkingDirectory `
        -WindowStyle Minimized
    if ($WaitSeconds -gt 0) { Start-Sleep -Seconds $WaitSeconds }
}

# ── 1. Redis ────────────────────────────────────────────────────────────────
$RedisExe = Join-Path $Root 'tools\redis\redis-server.exe'
if (Test-Path $RedisExe) {
    Start-Service -Title 'Redis' -WorkingDirectory (Join-Path $Root 'tools\redis') `
        -Command "`"$RedisExe`" --port 6379" -WaitSeconds 2
} else {
    Write-Host "Redis binary not found - expecting a system service." -ForegroundColor DarkYellow
}

# ── 2. ML service (consolidated Flask runtime) ──────────────────────────────
$ml = Join-Path $Root 'apps\ml-service'
if (Get-Command python -ErrorAction SilentlyContinue) {
    Start-Service -Title 'ML service (port 8000)' -WorkingDirectory $ml -Command 'python app.py' -WaitSeconds 5
} else {
    Write-Host "Python not found - the API will fall back to SQL heuristics." -ForegroundColor DarkYellow
}

# ── 3. API server ───────────────────────────────────────────────────────────
$server = Join-Path $Root 'apps\server'
Start-Service -Title 'API server (port 5000)' -WorkingDirectory $server -Command 'node index.js' -WaitSeconds 4

# ── 4. React client ─────────────────────────────────────────────────────────
$client = Join-Path $Root 'apps\client'
Start-Service -Title 'React client (port 3000)' -WorkingDirectory $client -Command 'npm start' -WaitSeconds 10

Write-Host ''
Write-Host 'All services are starting in minimised windows.' -ForegroundColor Green
Write-Host 'Open http://localhost:3000 once the client reports "Compiled successfully".' -ForegroundColor White
Write-Host 'There are no demo accounts. Register the ones you need from http://localhost:3000/register' -ForegroundColor White
Write-Host 'The first account you register becomes the administrator; every later account takes the role you choose.' -ForegroundColor White
