@echo off
setlocal enabledelayedexpansion

echo ========================================================
echo   RizeWorld Live Class - Android Windows Build Script
echo ========================================================

set "SDK=%LOCALAPPDATA%\Android\Sdk"
set "BUILD_TOOLS=%SDK%\build-tools\36.0.0"
set "PLATFORM=%SDK%\platforms\android-37.0\android.jar"
set "JBR=C:\Program Files\Android\Android Studio\jbr"
set "JAVA_HOME=%JBR%"
set "PATH=%JBR%\bin;%BUILD_TOOLS%;%SDK%\platform-tools;%PATH%"

set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "MAIN_DIR=%APP_DIR%\app\src\main"
set "BUILD_DIR=%APP_DIR%\build"

echo.
echo [1/6] Preparing build directories...
if exist "%BUILD_DIR%" rmdir /s /q "%BUILD_DIR%"
mkdir "%BUILD_DIR%\gen"
mkdir "%BUILD_DIR%\obj"
mkdir "%BUILD_DIR%\dex"
mkdir "%BUILD_DIR%\assets\www"

echo [2/6] Syncing latest Web frontend assets...
xcopy /E /I /Y "%MAIN_DIR%\assets\www\*" "%BUILD_DIR%\assets\www\" >nul

echo [3/6] Packaging resources with aapt2...
"%BUILD_TOOLS%\aapt2.exe" compile --dir "%MAIN_DIR%\res" -o "%BUILD_DIR%\res.zip"
"%BUILD_TOOLS%\aapt2.exe" link ^
  -o "%BUILD_DIR%\unaligned.apk" ^
  --manifest "%MAIN_DIR%\AndroidManifest.xml" ^
  -I "%PLATFORM%" ^
  --java "%BUILD_DIR%\gen" ^
  "%BUILD_DIR%\res.zip"
if %ERRORLEVEL% neq 0 (
  echo [ERROR] aapt2 packaging failed!
  pause
  exit /b 1
)

echo [4/6] Compiling Java classes with JBR javac...
"%JBR%\bin\javac.exe" -source 11 -target 11 ^
  -cp "%PLATFORM%" ^
  -d "%BUILD_DIR%\obj" ^
  "%MAIN_DIR%\java\com\rizeworld\liveclass\MainActivity.java" "%MAIN_DIR%\java\com\rizeworld\liveclass\ScreenCaptureService.java"
if %ERRORLEVEL% neq 0 (
  echo [ERROR] Java compilation failed!
  pause
  exit /b 1
)

echo [5/6] Converting bytecode to DEX with d8...
call "%BUILD_TOOLS%\d8.bat" ^
  --lib "%PLATFORM%" ^
  --output "%BUILD_DIR%\dex" ^
  "%BUILD_DIR%\obj\com\rizeworld\liveclass\*.class"
if %ERRORLEVEL% neq 0 (
  echo [ERROR] d8 bytecode generation failed!
  pause
  exit /b 1
)

echo [6/6] Packaging and signing APK...
"%JBR%\bin\jar.exe" -uf "%BUILD_DIR%\unaligned.apk" -C "%BUILD_DIR%" assets
"%JBR%\bin\jar.exe" -uf "%BUILD_DIR%\unaligned.apk" -C "%BUILD_DIR%\dex" classes.dex

"%BUILD_TOOLS%\zipalign.exe" -f 4 "%BUILD_DIR%\unaligned.apk" "%BUILD_DIR%\aligned.apk"

set "KEYSTORE=%APP_DIR%\debug.keystore"
if not exist "%KEYSTORE%" (
  echo Generating debug keystore...
  "%JBR%\bin\keytool.exe" -genkeypair ^
    -keystore "%KEYSTORE%" ^
    -storepass android ^
    -keypass android ^
    -alias androiddebugkey ^
    -keyalg RSA ^
    -keysize 2048 ^
    -validity 10000 ^
    -dname "CN=Android Debug,O=Android,C=US"
)

call "%BUILD_TOOLS%\apksigner.bat" sign ^
  --ks "%KEYSTORE%" ^
  --ks-pass pass:android ^
  --key-pass pass:android ^
  --out "%APP_DIR%\RizeWorldLiveClass.apk" ^
  "%BUILD_DIR%\aligned.apk"

echo.
echo ========================================================
echo   SUCCESS: APK generated at:
echo   %APP_DIR%\RizeWorldLiveClass.apk
echo ========================================================
echo.
pause
