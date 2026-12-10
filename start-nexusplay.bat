@echo off
setlocal EnableExtensions

echo ========================================================================
echo   Launching NexusPlay (Backend H2 + Vite Frontend)
echo ========================================================================
echo.

:: Stop any stale listeners cleanly so both CMD windows own their ports
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":8080 " ^| findstr "LISTENING"') do (
    taskkill /PID %%P /F >nul 2>&1
)
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5175 " ^| findstr "LISTENING"') do (
    taskkill /PID %%P /F >nul 2>&1
)

start "NexusPlay Backend (H2 - 8080)" cmd /k call "%~dp0start-backend-h2.bat"
start "NexusPlay Frontend (Vite - 5175)" cmd /k call "%~dp0start-frontend.bat"

echo [OK] Started two CMD windows:
echo   1. NexusPlay Backend  -> http://127.0.0.1:8080
echo   2. NexusPlay Frontend -> http://localhost:5175
echo.
echo Wait until the Backend window prints "Started NexusPlayApplication", then open:
echo   http://localhost:5175/snacks
echo.
pause
