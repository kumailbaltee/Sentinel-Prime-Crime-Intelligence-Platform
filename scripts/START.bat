@echo off
setlocal EnableDelayedExpansion
title Sentinel Prime - Automatic Startup

REM Resolve the repository root from this script's location
set "ROOT=%~dp0.."
cd /d "%ROOT%"

echo ================================================
echo    SENTINEL PRIME - AUTOMATIC STARTUP
echo ================================================
echo    Repository: %CD%
echo.

REM ============================================================
REM  PART 1 - REDIS
REM ============================================================
echo [1/8] Checking Redis...
set "REDIS_PATH="
if exist "tools\redis\redis-server.exe"       set "REDIS_PATH=%CD%\tools\redis\redis-server.exe"
if not defined REDIS_EXE if exist "C:\Program Files\Redis\redis-server.exe" set "REDIS_PATH=C:\Program Files\Redis\redis-server.exe"
if not defined REDIS_PATH if exist "C:\Redis\redis-server.exe"         set "REDIS_PATH=C:\Redis\redis-server.exe"

if not defined REDIS_PATH (
    echo    Redis not found - downloading the Windows build into tools\redis ...
    if not exist "tools\redis" mkdir "tools\redis"
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
      "$zip=Join-Path '%CD%' 'tools\redis\Redis-x64-3.2.100.zip';" ^
      "$dest=Join-Path '%CD%' 'tools\redis';" ^
      "$url='https://github.com/microsoftarchive/redis/releases/download/win-3.2.100/Redis-x64-3.2.100.zip';" ^
      "New-Item -ItemType Directory -Force -Path $dest | Out-Null;" ^
      "if (-not (Test-Path $zip) -or ((Get-Item $zip).Length -lt 1000000)) { Write-Host '    Downloading Redis...'; Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing | Out-Null };" ^
      "if (-not (Test-Path $zip)) { exit 1 };" ^
      "Write-Host '    Extracting...'; Expand-Archive -Path $zip -DestinationPath $dest -Force;" ^
      "$nested=Join-Path $dest 'Redis-x64-3.2.100';" ^
      "if (Test-Path (Join-Path $nested 'redis-server.exe')) { Copy-Item (Join-Path $nested '*') $dest -Recurse -Force; Remove-Item $nested -Recurse -Force -ErrorAction SilentlyContinue }"
    if errorlevel 1 (
        echo    ERROR: failed to download or extract Redis.
        pause
        exit /b 1
    )
    set "REDIS_PATH=%CD%\tools\redis\redis-server.exe"
)
echo    Redis: %REDIS_PATH%
echo.

REM ============================================================
REM  PART 2 - POSTGRESQL
REM ============================================================
echo [2/8] Checking PostgreSQL...
netstat -aon 2>nul | find ":5432" | find "LISTENING" >nul
if errorlevel 1 (
    echo    PostgreSQL is not listening on 5432. Starting the Windows service...
    net start postgresql-x64-18 >nul 2>&1
    net start postgresql-x64-16 >nul 2>&1
    net start postgresql-x64-17 >nul 2>&1
    timeout /t 4 /nobreak >nul
    netstat -aon 2>nul | find ":5432" | find "LISTENING" >nul
    if errorlevel 1 (
        echo    WARNING: PostgreSQL still not reachable. Start it manually.
    ) else (
        echo    PostgreSQL started.
    )
) else (
    echo    PostgreSQL is running.
)
echo.

REM ============================================================
REM  PART 3 - ENVIRONMENT FILES
REM ============================================================
echo [3/8] Preparing environment files...
where node >nul 2>&1
if errorlevel 1 (
    echo    WARNING: Node.js not found - install Node.js 18+ and run scripts\setup.bat.
) else (
    call node scripts\init-env.js
)
echo.

REM ============================================================
REM  PART 4 - NODE DEPENDENCIES
REM ============================================================
echo [4/8] Checking Node.js dependencies...
where node >nul 2>&1
if errorlevel 1 (
    echo    ERROR: Node.js is not installed or not on PATH.
    pause
    exit /b 1
)
if not exist "apps\server\node_modules" (
    echo    Installing server packages...
    call npm --prefix "apps\server" install --no-audit --no-fund
    if errorlevel 1 ( echo    ERROR: server npm install failed. & pause & exit /b 1 )
)
if not exist "apps\client\node_modules" (
    echo    Installing client packages...
    call npm --prefix "apps\client" install --no-audit --no-fund
    if errorlevel 1 ( echo    ERROR: client npm install failed. & pause & exit /b 1 )
)
echo    Node modules OK.
echo.

REM ============================================================
REM  PART 5 - PYTHON DEPENDENCIES
REM ============================================================
echo [5/8] Checking Python packages...
where python >nul 2>&1
if errorlevel 1 (
    echo    WARNING: Python not on PATH - the API will fall back to SQL heuristics.
) else (
    python -c "import flask" 2>nul
    if errorlevel 1 (
        echo    Installing Python packages...
        python -m pip install -r "apps\ml-service\requirements.txt" --quiet
    )
    echo    Python packages OK.
)
echo.

REM ============================================================
REM  PART 6 - ML MODELS
REM ============================================================
echo [6/8] Checking ML models...
set "TRAIN_MODELS=0"
if not exist "apps\ml-service\models\crime_forecast\model.pkl"              set "TRAIN_MODELS=1"
if not exist "apps\ml-service\models\behavior_profiler\profiler_model.pkl"  set "TRAIN_MODELS=1"

if "!TRAIN_MODELS!"=="1" (
    echo    Training the missing models - this may take a few minutes...
    pushd "apps\ml-service"
    python models\crime_forecast\generate_data.py
    python models\crime_forecast\train.py
    python models\behavior_profiler\generate_data.py
    python models\behavior_profiler\train.py
    popd
    echo    ML models trained.
) else (
    echo    ML models OK.
)
echo    Threat analyzer uses the base DistilBERT model downloaded on first use.
echo.

REM ============================================================
REM  PART 7 - START THE SERVICES
REM ============================================================
echo [7/8] Starting services...
if defined REDIS_PATH (
    start "SENTINEL-REDIS" cmd /k "\"%REDIS_PATH%\" --port 6379"
    timeout /t 3 /nobreak >nul
)
if exist "apps\ml-service" (
    start "SENTINEL-ML" cmd /k "cd /d \"%CD%\apps\ml-service\" && python app.py"
    timeout /t 5 /nobreak >nul
)
start "SENTINEL-BACKEND" cmd /k "cd /d \"%CD%\apps\server\" && node index.js"
timeout /t 5 /nobreak >nul
start "SENTINEL-FRONTEND" cmd /k "cd /d \"%CD%\apps\client\" && npm start"
timeout /t 8 /nobreak >nul
echo    Redis / ML / API / Client launched.
echo.

REM ============================================================
REM  PART 8 - OPEN THE APP
REM ============================================================
echo [8/8] Opening http://localhost:3000 ...
timeout /t 5 /nobreak >nul
start http://localhost:3000

echo.
echo ================================================
echo    SENTINEL PRIME IS RUNNING
echo ================================================
echo    Client : http://localhost:3000
echo    API    : http://localhost:5000
echo    ML     : http://localhost:8000
echo.
echo    There are no demo accounts. Register the ones
echo    you need from the sign-up screen:
echo.
echo      http://localhost:3000/register
echo.
echo    The first account you register becomes the
echo    administrator; every later account takes the
echo    role you choose.
echo.
echo    Press any key to close this window.
pause > nul
