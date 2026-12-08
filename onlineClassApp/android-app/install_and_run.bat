@echo off
setlocal enabledelayedexpansion

echo ========================================================
echo   Install and Run RizeWorld Live Class on Android
echo ========================================================

set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "APK=%~dp0RizeWorldLiveClass.apk"

if not exist "%ADB%" (
  echo [ERROR] adb.exe not found at %ADB%
  pause
  exit /b 1
)

echo.
echo Checking connected devices or running emulators...
"%ADB%" devices

echo.
echo Installing APK to all connected devices/emulators...
set /a COUNT=0
for /f "tokens=1,2" %%a in ('"%ADB%" devices') do (
  if "%%b"=="device" (
    set /a COUNT+=1
    echo Installing on %%a...
    "%ADB%" -s %%a install -r "%APK%"
    if !ERRORLEVEL! neq 0 (
      echo [ERROR] Installation failed on %%a.
      pause
      exit /b 1
    )
    echo Restarting RizeWorld Live Class fresh on %%a...
    "%ADB%" -s %%a shell am force-stop com.rizeworld.liveclass
    "%ADB%" -s %%a shell am start -n com.rizeworld.liveclass/.MainActivity
  )
)

if !COUNT! equ 0 (
  echo [ERROR] No running device or emulator found. Start emulators first.
  pause
  exit /b 1
)

echo.
echo App launched successfully on !COUNT! device(s^)/emulator(s^)!
pause
