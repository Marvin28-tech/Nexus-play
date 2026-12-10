@echo off
setlocal EnableExtensions EnableDelayedExpansion

:: Check if port 8080 is already listening
set "EXISTING_PID="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":8080 " ^| findstr "LISTENING"') do (
    set "EXISTING_PID=%%P"
)
if defined EXISTING_PID (
    echo [INFO] Backend is already running on port 8080 ^(PID %EXISTING_PID%^).
    choice /c RK /n /t 4 /d R /m "Press [R] to restart with latest code or [K] to keep running (auto-restarts in 4s): "
    if errorlevel 2 (
        echo Keeping existing backend on http://127.0.0.1:8080
        exit /b 0
    )
    echo Stopping PID %EXISTING_PID%...
    taskkill /PID %EXISTING_PID% /F >nul 2>&1
    timeout /t 2 /nobreak >nul
)

:: Load environment variables from .env (excluding Docker DB placeholders)
if exist "%~dp0.env" (
    for /f "usebackq eol=# tokens=1,* delims==" %%A in ("%~dp0.env") do (
        if /i "%%A"=="ARENA_TIMEZONE" if not "%%B"=="" set "ARENA_TIMEZONE=%%B"
        if /i "%%A"=="FRONTEND_URL" if not "%%B"=="" set "FRONTEND_URL=%%B"
        if /i "%%A"=="CORS_ALLOWED_ORIGINS" if not "%%B"=="" set "CORS_ALLOWED_ORIGINS=%%B"
        if /i "%%A"=="JWT_SECRET" if not "%%B"=="" set "JWT_SECRET=%%B"
        if /i "%%A"=="GOOGLE_CLIENT_ID" if not "%%B"=="" set "GOOGLE_CLIENT_ID=%%B"
        if /i "%%A"=="CAFE_UPI_ID" if not "%%B"=="" set "CAFE_UPI_ID=%%B"
        if /i "%%A"=="CAFE_UPI_NAME" if not "%%B"=="" set "CAFE_UPI_NAME=%%B"
        if /i "%%A"=="STRIPE_SECRET_KEY" if not "%%B"=="" set "STRIPE_SECRET_KEY=%%B"
        if /i "%%A"=="STRIPE_WEBHOOK_SECRET" if not "%%B"=="" set "STRIPE_WEBHOOK_SECRET=%%B"
        if /i "%%A"=="RAZORPAY_KEY_ID" if not "%%B"=="" set "RAZORPAY_KEY_ID=%%B"
        if /i "%%A"=="RAZORPAY_KEY_SECRET" if not "%%B"=="" set "RAZORPAY_KEY_SECRET=%%B"
        if /i "%%A"=="RAZORPAY_WEBHOOK_SECRET" if not "%%B"=="" set "RAZORPAY_WEBHOOK_SECRET=%%B"
        if /i "%%A"=="DEV_EXPOSE_OTP" if not "%%B"=="" set "DEV_EXPOSE_OTP=%%B"
        if /i "%%A"=="SIGNUP_BONUS" if not "%%B"=="" set "SIGNUP_BONUS=%%B"
        if /i "%%A"=="MYSQL_ROOT_PASSWORD" if not "%%B"=="" set "_ENV_MYSQL_ROOT_PASSWORD=%%B"
    )
)

if "%ARENA_TIMEZONE%"=="" set "ARENA_TIMEZONE=Asia/Kolkata"
if "%FRONTEND_URL%"=="" set "FRONTEND_URL=http://localhost:5175"
if "%CORS_ALLOWED_ORIGINS%"=="" set "CORS_ALLOWED_ORIGINS=http://localhost:5175,http://127.0.0.1:5175,http://localhost"
if "%CAFE_UPI_ID%"=="" set "CAFE_UPI_ID=nexusplay.arena@okaxis"
if "%CAFE_UPI_NAME%"=="" set "CAFE_UPI_NAME=NexusPlay Arena"
if "%DB_USER%"=="" set "DB_USER=root"
if "%DB_PASSWORD%"=="" (
    if defined _ENV_MYSQL_ROOT_PASSWORD (
        set "DB_PASSWORD=%_ENV_MYSQL_ROOT_PASSWORD%"
    ) else (
        set "DB_PASSWORD=1234"
    )
)

cd /d "%~dp0backend"

echo.
echo ========================================================================
echo   NexusPlay Backend ^(MySQL: localhost:3306/nexusplay^)
echo   Base URL  : http://127.0.0.1:8080
echo   Timezone  : %ARENA_TIMEZONE%
echo   Frontend  : %FRONTEND_URL%
echo ========================================================================
echo   Updated Endpoints:
echo     GET  /actuator/health               GET  /api/time
echo     GET  /api/auth/google/config        POST /api/auth/google
echo     GET  /api/stations                  GET  /api/stations/{id}/availability
echo     GET  /api/bookings/policy           GET  /api/bookings/quote
echo     POST /api/bookings                  POST /api/bookings/{id}/extend
echo     POST /api/waitlist                  GET  /api/waitlist/my
echo     GET  /api/events/stream             GET  /api/wallet/me
echo     POST /api/admin/bookings/walk-in    POST /api/admin/bookings/reassign
echo     POST /api/admin/bookings/check-in   GET  /api/admin/support/tickets
echo ========================================================================
echo.

call mvn compile spring-boot:run
echo.
echo [ERROR] Backend stopped. If you saw "Access denied for user 'root'@'localhost'", set DB_PASSWORD or run start-backend-h2.bat instead.
pause
