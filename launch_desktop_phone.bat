@echo off
echo ========================================================
echo   Launching Android Phone Directly on Desktop Window
echo ========================================================

set "EMULATOR=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"

if not exist "%EMULATOR%" (
  echo [ERROR] emulator.exe not found at %EMULATOR%
  pause
  exit /b 1
)

for /f "tokens=*" %%a in ('dir /b /a-d "%USERPROFILE%\.android\avd\*.ini"') do (
    set "AVD_NAME=%%~na"
    goto :start_emu
)

echo [ERROR] No AVD found in %USERPROFILE%\.android\avd\
pause
exit /b 1

:start_emu
echo Starting: %AVD_NAME% as standalone desktop window...
start "" "%EMULATOR%" -avd "%AVD_NAME%"
echo.
echo Phone emulator launched on Desktop!
