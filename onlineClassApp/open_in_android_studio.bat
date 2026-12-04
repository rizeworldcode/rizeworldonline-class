@echo off
echo ========================================================
echo   Launching Android Studio with RizeWorld Live Class
echo ========================================================

set "STUDIO=C:\Program Files\Android\Android Studio\bin\studio64.exe"
set "PROJECT=%~dp0android-app"

if not exist "%STUDIO%" (
  echo [ERROR] Android Studio not found at %STUDIO%
  pause
  exit /b 1
)

echo Opening project: %PROJECT% in Android Studio...
start "" "%STUDIO%" "%PROJECT%"
