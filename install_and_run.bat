@echo off
setlocal enabledelayedexpansion

echo ========================================================
echo   Install and Run RizeWorld Live Class on Android
echo ========================================================

set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "APK=%~dp0onlineClassApp\android-app\RizeWorldLiveClass.apk"
if not exist "%APK%" set "APK=%~dp0android-app\RizeWorldLiveClass.apk"

if not exist "%ADB%" (
  echo [ERROR] adb.exe not found at %ADB%
  pause
  exit /b 1
)

echo.
echo Checking connected devices or running emulators...
"%ADB%" devices

echo.
echo Installing APK to device/emulator...
"%ADB%" install -r "%APK%"
if !ERRORLEVEL! neq 0 (
  echo [ERROR] Installation failed. Make sure an emulator is running.
  pause
  exit /b 1
)

echo.
echo Restarting RizeWorld Live Class fresh...
"%ADB%" shell am force-stop com.rizeworld.liveclass
"%ADB%" shell am start -n com.rizeworld.liveclass/.MainActivity

echo.
echo App launched successfully!
pause
