@echo off
setlocal EnableDelayedExpansion
title Sentinel Prime - Demo Mode

REM Resolve the repository root from this script's location
set "ROOT=%~dp0.."
cd /d "%ROOT%"

echo ================================================
echo    SENTINEL PRIME - DEMO MODE (FAST START)
echo ================================================
echo    Repository: %CD%
echo.

REM ============================================================
REM  DEMO ENVIRONMENT
REM  OTP is printed in the API console instead of being emailed,
REM  and the database is prepared from the bundled schema.
REM ============================================================
set "PGPATH="
for %%V in (18 17 16 15 14) do (
    if not defined PGPATH if exist "C:\Program Files\PostgreSQL\%%V\bin\psql.exe" set "PGPATH=C:\Program Files\PostgreSQL\%%V\bin"
)

REM Create local .env files with freshly generated random secrets when missing.
REM Existing .env files are left untouched; no secrets are hard-coded here.
node scripts\init-env.js --demo
if errorlevel 1 (
    echo    ERROR: could not prepare the environment files.
    echo    Install Node.js 18+ and run scripts\setup.bat first.
    pause
    exit /b 1
)
echo.

REM ============================================================
REM  REDIS
REM ============================================================
set "REDIS_PATH=%CD%\tools\redis\redis-server.exe"
if not exist "%REDIS_PATH%" set "REDIS_PATH="
netstat -aon 2>nul | find ":6379" | find "LISTENING" >nul
if errorlevel 1 (
    if defined REDIS_PATH (
        start "SENTINEL-REDIS" cmd /k "\"%REDIS_PATH%\" --port 6379"
        timeout /t 2 /nobreak >nul
        echo    Redis started.
    ) else (
        echo    WARNING: Redis not found and not running. Some features will degrade.
    )
) else (
    echo    Redis already running.
)
echo.

REM ============================================================
REM  POSTGRESQL + DATABASE
REM ============================================================
netstat -aon 2>nul | find ":5432" | find "LISTENING" >nul
if errorlevel 1 (
    echo    Starting PostgreSQL...
    net start postgresql-x64-18 >nul 2>&1
    net start postgresql-x64-17 >nul 2>&1
    net start postgresql-x64-16 >nul 2>&1
    timeout /t 4 /nobreak >nul
)

if exist "%PGPATH%\psql.exe" (
    set "PGPASSWORD="
    for /f "usebackq tokens=1,* delims==" %%A in ("apps\server\.env") do if /i "%%A"=="DB_PASSWORD" set "PGPASSWORD=%%B"
    if not defined PGPASSWORD set /p "PGPASSWORD=PostgreSQL password for user postgres: "
    "%PGPATH%\psql.exe" -U postgres -h localhost -c "SELECT 1" >nul 2>&1
    if errorlevel 1 (
        echo    WARNING: cannot reach PostgreSQL with the configured password.
        echo    Update DB_PASSWORD in apps\server\.env if needed.
    ) else (
        "%PGPATH%\psql.exe" -U postgres -h localhost -c "CREATE DATABASE sentinel_prime;" >nul 2>&1
        "%PGPATH%\psql.exe" -U postgres -h localhost -d sentinel_prime -f "database\schema.sql" >nul 2>&1
        "%PGPATH%\psql.exe" -U postgres -h localhost -d sentinel_prime -f "database\seed.sql" >nul 2>&1
        echo    Database prepared.
    )
) else (
    echo    WARNING: psql not found at %PGPATH% - skipping database setup.
)
echo.

REM ============================================================
REM  START THE SERVICES
REM ============================================================
echo    Starting API, ML service and client...
start "SENTINEL-ML" cmd /k "cd /d \"%CD%\apps\ml-service\" && python app.py"
timeout /t 4 /nobreak >nul
start "SENTINEL-BACKEND" cmd /k "cd /d \"%CD%\apps\server\" && node index.js"
timeout /t 4 /nobreak >nul
start "SENTINEL-FRONTEND" cmd /k "cd /d \"%CD%\apps\client\" && npm start"
timeout /t 8 /nobreak >nul

start http://localhost:3000

echo.
echo ================================================
echo    SENTINEL PRIME IS RUNNING
echo ================================================
echo    Client : http://localhost:3000
echo.
echo    There are no demo accounts. Create the accounts
echo    you need from the sign-up screen:
echo.
echo      http://localhost:3000/register
echo.
echo    Pick the role you want and a real email address -
echo    a one-time verification code is sent to it.
echo.
echo    The first account you register becomes the
echo    administrator; every later account takes the
echo    role you choose.
echo.
pause
