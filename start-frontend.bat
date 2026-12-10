@echo off
setlocal EnableExtensions EnableDelayedExpansion

if "%VITE_API_TARGET%"=="" set "VITE_API_TARGET=http://127.0.0.1:8080"

:: Check if port 5175 is already listening
set "EXISTING_PID="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5175 " ^| findstr "LISTENING"') do (
    set "EXISTING_PID=%%P"
)
if defined EXISTING_PID (
    echo [INFO] Frontend is already running on port 5175 ^(PID %EXISTING_PID%^).
    choice /c RK /n /t 4 /d R /m "Press [R] to restart frontend or [K] to keep running (auto-restarts in 4s): "
    if errorlevel 2 (
        echo Keeping existing frontend on http://localhost:5175
        exit /b 0
    )
    echo Stopping PID %EXISTING_PID%...
    taskkill /PID %EXISTING_PID% /F >nul 2>&1
    timeout /t 1 /nobreak >nul
)

cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo Installing frontend dependencies...
    call npm.cmd install
)

:: Check backend reachability
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri '%VITE_API_TARGET%/actuator/health' -TimeoutSec 2; if ($r.status -eq 'UP') { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %ERRORLEVEL%==0 (
    echo [OK] Backend is UP at %VITE_API_TARGET%
) else (
    echo [WARN] Backend is not responding at %VITE_API_TARGET% yet.
    echo        Start start-backend-h2.bat ^(or start-backend.bat^) so /api requests succeed.
)

echo.
echo ========================================================================
echo   NexusPlay Frontend ^(Vite^)
echo   App URL   : http://localhost:5175
echo   API Proxy : /api/* -^> %VITE_API_TARGET%/api/*
echo ========================================================================
echo   App Routes:
echo     /stations      /snacks        /bookings
echo     /memberships   /wallet        /contact
echo     /admin         /login         /register
echo ========================================================================
echo.

call npm.cmd run dev
echo.
pause
