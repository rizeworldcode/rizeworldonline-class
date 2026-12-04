@echo off
echo ========================================================
echo   RizeWorld Live Class - Master Control Panel
echo ========================================================
echo.
echo   [1] Start Backend Server (port 5001)
echo   [2] Build Android APK (build_apk.bat)
echo   [3] Open in Android Studio
echo   [4] Install and Run on Android (Emulator or Phone)
echo   [5] Start All (Backend + Open Android Studio)
echo.
set /p choice="Enter choice (1-5): "

if "%choice%"=="1" goto start_backend
if "%choice%"=="2" goto build_apk
if "%choice%"=="3" goto open_studio
if "%choice%"=="4" goto install_run
if "%choice%"=="5" goto start_all
goto end

:start_backend
start "RizeWorld Backend Server" cmd /k "cd /d %~dp0backend && node server.js"
goto end

:build_apk
call "%~dp0android-app\build_apk.bat"
goto end

:open_studio
start "" "C:\Program Files\Android\Android Studio\bin\studio64.exe" "%~dp0android-app"
goto end

:install_run
call "%~dp0android-app\install_and_run.bat"
goto end

:start_all
start "RizeWorld Backend Server" cmd /k "cd /d %~dp0backend && node server.js"
start "" "C:\Program Files\Android\Android Studio\bin\studio64.exe" "%~dp0android-app"
goto end

:end
