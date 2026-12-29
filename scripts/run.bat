@echo off
setlocal EnableDelayedExpansion
title Sentinel Prime - Launch Services

REM Resolve the repository root from this script's location
set "ROOT=%~dp0.."
cd /d "%ROOT%"

echo ================================================
echo    SENTINEL PRIME - STARTING SERVICES
echo ================================================
echo    Repository: %CD%
echo.

REM ============================================================
REM  REDIS
REM ============================================================
echo [1/4] Starting Redis...
set "REDIS_EXE="
if exist "tools\redis\redis-server.exe" set "REDIS_EXE=%CD%\tools\redis\redis-server.exe"
if not defined REDIS_EXE if exist "C:\Program Files\Redis\redis-server.exe" set "REDIS_EXE=C:\Program Files\Redis\redis-server.exe"
if not defined REDIS_EXE if exist "C:\Redis\redis-server.exe"         set "REDIS_EXE=C:\Redis\redis-server.exe"

if defined REDIS_EXE (
    start "SENTINEL-REDIS" cmd /k "\"%REDIS_EXE%\" --port 6379"
    timeout /t 3 /nobreak > nul
    echo    Redis started on port 6379
) else (
    echo    Redis binary not found - assuming a system service is running.
)
echo.

REM ============================================================
REM  ML SERVICE
REM ============================================================
echo [2/4] Starting the ML service (Flask)...
where python >nul 2>&1
if errorlevel 1 (
    echo    WARNING: python not found - the API will fall back to SQL heuristics.
) else (
    start "SENTINEL-ML" cmd /k "cd /d \"%CD%\apps\ml-service\" && python app.py"
    timeout /t 5 /nobreak > nul
    echo    ML service started on port 8000
)
echo.

REM ============================================================
REM  API SERVER
REM ============================================================
echo [3/4] Starting the API server (Node.js)...
start "SENTINEL-BACKEND" cmd /k "cd /d \"%CD%\apps\server\" && node index.js"
timeout /t 5 /nobreak > nul
echo    API started on port 5000
echo.

REM ============================================================
REM  REACT CLIENT
REM ============================================================
echo [4/4] Starting the React client...
start "SENTINEL-FRONTEND" cmd /k "cd /d \"%CD%\apps\client\" && npm start"
timeout /t 8 /nobreak > nul
echo    Client started on port 3000
echo.

echo ================================================
echo    ALL SERVICES ARE RUNNING
echo ================================================
echo    Redis:       localhost:6379
echo    ML Service:  localhost:8000
echo    API:         localhost:5000
echo    Client:      localhost:3000
echo.
echo    Opening the browser in 5 seconds...
timeout /t 5 /nobreak > nul
start http://localhost:3000
echo.
echo    Press any key to close this window.
echo    (The services keep running in their own windows.)
pause > nul
