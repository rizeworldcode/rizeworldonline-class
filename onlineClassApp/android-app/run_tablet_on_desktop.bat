@echo off
echo ========================================================
echo   Starting Android Tablet Standalone on Desktop
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"

if not exist "%EMU%" (
  echo [ERROR] Emulator not found at %EMU%
  pause
  exit /b 1
)

set "TARGET_AVD="
for /f "tokens=*" %%i in ('"%EMU%" -list-avds') do (
  echo %%i | findstr /i "tablet" >nul
  if not errorlevel 1 (
    set "TARGET_AVD=%%i"
    goto :launch
  )
)

echo [ERROR] No Tablet AVD found!
pause
exit /b 1

:launch
echo Launching %TARGET_AVD% directly onto your Windows Desktop...
start "" "%EMU%" -avd "%TARGET_AVD%"
echo.
echo Tablet is opening on Desktop!
