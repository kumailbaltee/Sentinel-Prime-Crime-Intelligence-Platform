@echo off
title Sentinel Prime - Stop Services

echo Stopping Sentinel Prime...
taskkill /F /FI "WINDOWTITLE eq SENTINEL-REDIS*"    /T 2>nul
taskkill /F /FI "WINDOWTITLE eq SENTINEL-ML*"       /T 2>nul
taskkill /F /FI "WINDOWTITLE eq SENTINEL-BACKEND*"  /T 2>nul
taskkill /F /FI "WINDOWTITLE eq SENTINEL-FRONTEND*" /T 2>nul

REM Fall back to killing whatever is listening on the platform ports.
for %%p in (3000 5000 8000 6379) do (
    for /f "tokens=5" %%a in ('netstat -aon ^| find ":%%p" ^| find "LISTENING"') do taskkill /F /PID %%a 2>nul
)

echo All Sentinel Prime services stopped.
pause
