@echo off
echo ========================================================
echo   Launching RizeWorld Live Class Web Portal
echo ========================================================
cd /d "%~dp0web"
start http://localhost:5174
npm run dev
pause
