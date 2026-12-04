@echo off
echo ========================================================
echo   Starting Android Phone Standalone on Desktop
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"

if not exist "%EMU%" (
  echo [ERROR] Emulator not found at %EMU%
  pause
  exit /b 1
)

for /f "tokens=*" %%i in ('"%EMU%" -list-avds') do (
  set "TARGET_AVD=%%i"
  if not "%%i"=="" goto :launch
)

echo [ERROR] No AVDs found!
pause
exit /b 1

:launch
echo Launching %TARGET_AVD% directly onto your Windows Desktop...
start "" "%EMU%" -avd "%TARGET_AVD%"
echo.
echo Phone is opening on Desktop!
