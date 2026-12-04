@echo off
echo ========================================================
echo   Building RizeWorldLiveClass.exe for Windows PC
echo ========================================================
set "CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe"

"%CSC%" /target:winexe /optimize+ /win32icon:"%~dp0rizeworld.ico" /out:"%~dp0RizeWorldLiveClass.exe" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "%~dp0RizeWorldDesktopApp.cs"

if %ERRORLEVEL% NEQ 0 (
  echo Build failed!
  exit /b 1
)
echo Built successfully: %~dp0RizeWorldLiveClass.exe
