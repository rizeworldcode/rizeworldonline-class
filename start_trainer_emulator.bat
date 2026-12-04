@echo off
echo ========================================================
echo   Starting Trainer Emulator (Pixel_Tablet - port 5556)
echo ========================================================

set "EMU=%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "APK=%~dp0onlineClassApp\android-app\RizeWorldLiveClass.apk"

for /d %%d in ("%USERPROFILE%\.android\avd\Pixel_Tablet.avd\*.lock") do rmdir /s /q "%%d" >nul 2>&1
del /q "%USERPROFILE%\.android\avd\Pixel_Tablet.avd\*.lock" >nul 2>&1

start "" "%EMU%" -avd Pixel_Tablet -port 5556 -gpu host -no-snapshot-load -cores 2 -memory 2048

echo Waiting for Pixel_Tablet to boot...
"%ADB%" -s emulator-5556 wait-for-device >nul 2>&1
:wait_boot
for /f "delims=" %%b in ('"%ADB%" -s emulator-5556 shell getprop sys.boot_completed 2^>nul') do set "BOOT=%%b"
if not "%BOOT%"=="1" (
  timeout /t 2 /nobreak >nul
  goto :wait_boot
)

"%ADB%" -s emulator-5556 reverse --remove-all >nul 2>&1
if exist "%APK%" (
  echo Launching RizeWorld Live Class app...
  "%ADB%" -s emulator-5556 install -r "%APK%"
  "%ADB%" -s emulator-5556 shell am start -n com.rizeworld.liveclass/.MainActivity
)

echo Done! Trainer Emulator (Pixel_Tablet) is ready.
pause
