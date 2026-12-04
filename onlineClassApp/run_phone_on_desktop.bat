@echo off
echo ========================================================
echo   Starting Android Phone Standalone on Desktop
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"

if not exist "%EMU%" (
  echo [ERROR] Emulator not found at %EMU%
  pause
  exit /b 1
)

echo Checking for background or hidden emulator instances...
if exist "%ADB%" (
  "%ADB%" devices | findstr /i "emulator-" >nul
  if not errorlevel 1 (
    echo [INFO] Closing previous hidden instance to open fresh desktop window...
    "%ADB%" -s emulator-5554 emu kill >nul 2>&1
    timeout /t 2 /nobreak >nul
  )
)

echo Listing available AVDs...
"%EMU%" -list-avds

for /f "tokens=*" %%i in ('"%EMU%" -list-avds') do (
  set "TARGET_AVD=%%i"
  if not "%%i"=="" goto :launch
)

echo [ERROR] No AVDs found!
pause
exit /b 1

:launch
echo.
echo Launching %TARGET_AVD% directly onto your Windows Desktop...
start "" "%EMU%" -avd "%TARGET_AVD%" -gpu host
echo.
echo Phone emulator window is opening on Desktop!
