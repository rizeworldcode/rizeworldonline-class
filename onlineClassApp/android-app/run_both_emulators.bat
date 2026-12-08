@echo off
echo ========================================================
echo   Launching Phone and Tablet Emulators on Desktop
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"

if not exist "%EMU%" (
  echo [ERROR] Emulator not found at %EMU%
  pause
  exit /b 1
)

for /f "tokens=*" %%i in ('"%EMU%" -list-avds') do (
  if not "%%i"=="" (
    echo Launching %%i on Desktop...
    start "" "%EMU%" -avd "%%i"
  )
)

echo.
echo All available emulators are opening on Desktop!
