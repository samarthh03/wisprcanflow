@echo off
setlocal
rem Rebuilds frontend\out after editing frontend\src. Needs Node 22 or newer.
rem The previous build is kept in frontend\out.backup and restored if the build fails.
cd /d "%~dp0frontend"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is required. Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm ci
  if errorlevel 1 goto failed
)
if exist out.backup rmdir /s /q out.backup
if exist out xcopy /e /i /q /y out out.backup >nul
call npm run build
if errorlevel 1 goto failed
if exist out.backup rmdir /s /q out.backup
echo Frontend rebuilt. Restart start-windows.bat and hard refresh the browser with Ctrl+Shift+R.
pause
exit /b 0
:failed
echo Build failed. Restoring the previous build.
if exist out rmdir /s /q out
if exist out.backup move out.backup out >nul
pause
exit /b 1
