@echo off
setlocal enabledelayedexpansion
echo ========================================================
echo   Launching 2 Android Emulators (Trainer + Student)
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "APK=%~dp0onlineClassApp\android-app\RizeWorldLiveClass.apk"

if not exist "%EMU%" (
  echo [ERROR] Emulator not found at %EMU%
  if /i not "%~1"=="--no-pause" pause
  exit /b 1
)

if not exist "%ADB%" (
  echo [ERROR] ADB not found at %ADB%
  if /i not "%~1"=="--no-pause" pause
  exit /b 1
)

echo [0/4] Cleaning any stuck emulator processes and lock files...
"%ADB%" -s emulator-5554 emu kill >nul 2>&1
"%ADB%" -s emulator-5556 emu kill >nul 2>&1
ping -n 3 127.0.0.1 >nul
taskkill /f /im qemu-system-x86_64.exe >nul 2>&1
taskkill /f /im emulator.exe >nul 2>&1
"%ADB%" kill-server >nul 2>&1
ping -n 3 127.0.0.1 >nul

for /d %%a in ("%USERPROFILE%\.android\avd\*.avd") do (
  for /d %%d in ("%%a\*.lock") do rmdir /s /q "%%d" >nul 2>&1
  del /q "%%a\*.lock" >nul 2>&1
)

echo [1/4] Starting ADB server...
"%ADB%" start-server >nul 2>&1

echo [2/4] Launching Medium_Phone_API_37.0 (emulator-5554)...
start "RizeWorld Phone (5554)" "%EMU%" -avd Medium_Phone_API_37.0 -port 5554 -gpu host -no-snapshot-load -no-boot-anim -cores 2 -memory 2048

ping -n 5 127.0.0.1 >nul

echo [3/4] Launching Pixel_Tablet (emulator-5556)...
start "RizeWorld Tablet (5556)" "%EMU%" -avd Pixel_Tablet -port 5556 -gpu host -no-snapshot-load -no-boot-anim -cores 2 -memory 2048

echo.
echo Both emulator windows are opening on your Desktop!
echo [4/4] Waiting for devices to finish booting (up to 120s)...

set /a WAIT_TRIES=0
:wait_boot_both
set /a WAIT_TRIES+=1
set "BOOT54="
set "BOOT56="
for /f "delims=" %%b in ('"%ADB%" -s emulator-5554 shell getprop sys.boot_completed 2^>nul') do set "BOOT54=%%b"
for /f "delims=" %%b in ('"%ADB%" -s emulator-5556 shell getprop sys.boot_completed 2^>nul') do set "BOOT56=%%b"

if "%BOOT54%"=="1" if "%BOOT56%"=="1" goto :both_ready
if !WAIT_TRIES! geq 60 (
  echo [WARN] Boot wait timed out after 120s ^(5554=%BOOT54%, 5556=%BOOT56%^). Checking connected devices...
  goto :both_ready
)
ping -n 3 127.0.0.1 >nul
goto :wait_boot_both

:both_ready
echo Devices ready! Current ADB devices:
"%ADB%" devices

if exist "%APK%" (
  echo.
  echo Installing/Updating RizeWorldLiveClass.apk on both emulators...
  if "%BOOT54%"=="1" (
    "%ADB%" -s emulator-5554 reverse --remove-all >nul 2>&1
    "%ADB%" -s emulator-5554 install -r "%APK%"
    "%ADB%" -s emulator-5554 shell am force-stop com.rizeworld.liveclass >nul 2>&1
    "%ADB%" -s emulator-5554 shell am start -n com.rizeworld.liveclass/.MainActivity
  ) else (
    echo [WARN] emulator-5554 did not finish booting cleanly; skipping APK install on 5554.
  )
  if "%BOOT56%"=="1" (
    "%ADB%" -s emulator-5556 reverse --remove-all >nul 2>&1
    "%ADB%" -s emulator-5556 install -r "%APK%"
    "%ADB%" -s emulator-5556 shell am force-stop com.rizeworld.liveclass >nul 2>&1
    "%ADB%" -s emulator-5556 shell am start -n com.rizeworld.liveclass/.MainActivity
  ) else (
    echo [WARN] emulator-5556 did not finish booting cleanly; skipping APK install on 5556.
  )
) else (
  echo [WARN] APK not found at %APK%
)

echo.
echo Done! Both emulators are open with RizeWorld Live Class App.
echo   - Phone ^(emulator-5554^): Login as Trainer ^(TR-101 / DC^) or Online Student ^(RW-7313 / RW-1404^)
echo   - Tablet ^(emulator-5556^): Login as Online Student ^(RW-7313 / RW-1404^) or Trainer
if /i not "%~1"=="--no-pause" pause
