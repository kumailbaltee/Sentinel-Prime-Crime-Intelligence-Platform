@echo off
setlocal EnableDelayedExpansion
title Sentinel Prime - First Time Setup

REM Resolve the repository root from this script's location
set "ROOT=%~dp0.."
cd /d "%ROOT%"

echo ================================================
echo    SENTINEL PRIME - FIRST TIME SETUP
echo ================================================
echo    Repository: %CD%
echo.

REM ============================================================
REM  STEP 1 - ENVIRONMENT FILES
REM ============================================================
echo [1/6] Preparing environment files...
where node >nul 2>&1
if errorlevel 1 (
    echo    WARNING: Node.js not found - install Node.js 18+ first.
    if not exist "apps\server\.env" copy /y "apps\server\.env.example" "apps\server\.env" >nul
    if not exist "apps\client\.env" copy /y "apps\client\.env.example" "apps\client\.env" >nul
    echo    Templates copied - fill in apps\server\.env before starting the platform.
) else (
    call node scripts\init-env.js
)
echo.

REM ============================================================
REM  STEP 2 - DATABASE
REM ============================================================
echo [2/6] Setting up the PostgreSQL database...
where psql >nul 2>&1
if errorlevel 1 (
    echo    WARNING: psql is not on PATH.
    echo    Add PostgreSQL's bin directory to PATH, or create the database manually:
    echo      createdb -U postgres sentinel_prime
    echo      psql -U postgres -d sentinel_prime -f database\schema.sql
    echo      psql -U postgres -d sentinel_prime -f database\seed.sql
) else (
    echo    Enter the PostgreSQL password when prompted.
    set /P PGPASSWORD=PostgreSQL password: 
    psql -U postgres -c "CREATE DATABASE sentinel_prime;" 2>nul
    psql -U postgres -d sentinel_prime -f "database\schema.sql"
    psql -U postgres -d sentinel_prime -f "database\seed.sql"
    echo    Database ready.
)
echo.

REM ============================================================
REM  STEP 3 - NODE DEPENDENCIES
REM ============================================================
echo [3/6] Installing Node.js dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
    echo    WARNING: root npm install failed - retrying per app.
    call npm --prefix "apps\server" install --no-audit --no-fund
    call npm --prefix "apps\client" install --no-audit --no-fund
)
echo.

REM ============================================================
REM  STEP 4 - PYTHON DEPENDENCIES
REM ============================================================
echo [4/6] Installing Python dependencies for the ML service...
where python >nul 2>&1
if errorlevel 1 (
    echo    WARNING: python is not on PATH - skipping.
) else (
    python -m pip install -r "apps\ml-service\requirements.txt" --quiet
)
echo.

REM ============================================================
REM  STEP 5 - TRAIN THE MODELS
REM ============================================================
echo [5/6] Training the machine-learning models...
where python >nul 2>&1
if errorlevel 1 (
    echo    Skipped - python not available.
) else (
    if not exist "apps\ml-service\models\crime_forecast\model.pkl" (
        python "apps\ml-service\models\crime_forecast\generate_data.py"
        python "apps\ml-service\models\crime_forecast\train.py"
    )
    if not exist "apps\ml-service\models\behavior_profiler\profiler_model.pkl" (
        python "apps\ml-service\models\behavior_profiler\generate_data.py"
        python "apps\ml-service\models\behavior_profiler\train.py"
    )
    echo    Threat analyzer uses the base DistilBERT model downloaded on first use.
    echo    Optional fine-tuning: python apps\ml-service\models\threat_analyzer\train.py
)
echo.

REM ============================================================
REM  STEP 6 - ACCOUNTS
REM ============================================================
echo [6/6] Preparing the first administrator...
echo    There are no demo accounts. Register the accounts you
echo    need from the sign-up screen once the app is running:
echo.
echo      http://localhost:3000/register
echo.
echo    The first account to register becomes the administrator.
echo    If you cannot reach the mailbox right now, run:
echo.
echo      node apps\server\create-admin.js
echo.

echo ================================================
echo    SETUP COMPLETE
echo ================================================
echo    Run  scripts\run.bat   to start the platform
echo    or   docker compose up -d --build
echo.
pause
