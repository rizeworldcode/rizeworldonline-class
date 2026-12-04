@echo off
echo ========================================================
echo   Launching 2 Android Emulators (Trainer + Student)
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "APK=%~dp0onlineClassApp\android-app\RizeWorldLiveClass.apk"

if not exist "%EMU%" (
  echo [ERROR] Emulator not found at %EMU%
  pause
  exit /b 1
)

echo [0/2] Cleaning any hidden/stuck emulator windows...
taskkill /f /im qemu-system-x86_64.exe >nul 2>&1
taskkill /f /im emulator.exe >nul 2>&1
timeout /t 2 /nobreak >nul
for /d %%d in ("%USERPROFILE%\.android\avd\Medium_Phone.avd\*.lock") do rmdir /s /q "%%d" >nul 2>&1
del /q "%USERPROFILE%\.android\avd\Medium_Phone.avd\*.lock" >nul 2>&1
for /d %%d in ("%USERPROFILE%\.android\avd\Pixel_Tablet.avd\*.lock") do rmdir /s /q "%%d" >nul 2>&1
del /q "%USERPROFILE%\.android\avd\Pixel_Tablet.avd\*.lock" >nul 2>&1

echo [1/2] Launching Medium_Phone_API_37.0 (port 5554)...
start "" "%EMU%" -avd Medium_Phone_API_37.0 -port 5554 -gpu host -no-snapshot-load -cores 2 -memory 2048

echo [2/2] Launching Pixel_Tablet (port 5556)...
start "" "%EMU%" -avd Pixel_Tablet -port 5556 -gpu host -no-snapshot-load -cores 2 -memory 2048

echo.
echo Both emulator windows are opening on your Desktop!
echo Waiting for devices to come online and finish booting...
"%ADB%" -s emulator-5554 wait-for-device >nul 2>&1
"%ADB%" -s emulator-5556 wait-for-device >nul 2>&1
"%ADB%" -s emulator-5554 reverse --remove-all >nul 2>&1
"%ADB%" -s emulator-5556 reverse --remove-all >nul 2>&1

:wait_boot
set "BOOT56="
for /f "delims=" %%b in ('"%ADB%" -s emulator-5556 shell getprop sys.boot_completed 2^>nul') do set "BOOT56=%%b"
if not "%BOOT56%"=="1" (
  timeout /t 2 /nobreak >nul
  goto :wait_boot
)

:wait_boot_5554
set "BOOT54="
for /f "delims=" %%b in ('"%ADB%" -s emulator-5554 shell getprop sys.boot_completed 2^>nul') do set "BOOT54=%%b"
if not "%BOOT54%"=="1" (
  timeout /t 2 /nobreak >nul
  goto :wait_boot_5554
)

if exist "%APK%" (
  echo Installing/Updating RizeWorldLiveClass.apk on both emulators...
  "%ADB%" -s emulator-5554 install --no-streaming -r "%APK%"
  "%ADB%" -s emulator-5556 install --no-streaming -r "%APK%"
  "%ADB%" -s emulator-5554 shell am force-stop com.rizeworld.liveclass >nul 2>&1
  "%ADB%" -s emulator-5556 shell am force-stop com.rizeworld.liveclass >nul 2>&1
  "%ADB%" -s emulator-5554 shell am start -n com.rizeworld.liveclass/.MainActivity
  "%ADB%" -s emulator-5556 shell am start -n com.rizeworld.liveclass/.MainActivity
)

echo.
echo Done! Both emulators are visible on Desktop with RizeWorld App open.
echo   - Emulator 1 (Medium_Phone): Login as Trainer (RW-TRN-104 / trainer123) or Student
echo   - Emulator 2 (Pixel_Tablet): Login as Student (RW-STU-2026 / rize12345) or Trainer
pause
