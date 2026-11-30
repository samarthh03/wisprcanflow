@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv
  if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
if errorlevel 1 goto failed
if not exist "frontend\out\studio.html" (
  call npm.cmd ci --prefix frontend --no-audit --no-fund
  if errorlevel 1 goto failed
  call npm.cmd run build --prefix frontend
  if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" run_local.py
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup or launch failed. Check the message above and confirm Python 3.11 or newer is installed.
pause
exit /b 1
