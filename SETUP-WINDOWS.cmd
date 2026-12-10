@echo off
cd /d "%~dp0"
where python >nul 2>nul || (echo Install Python 3.11 or 3.12 first. & pause & exit /b 1)
where npm >nul 2>nul || (echo Install Node.js LTS first. & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
if not exist backend\.venv\Scripts\python.exe python -m venv backend\.venv
if errorlevel 1 goto failed
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 goto failed
pushd frontend
call npm ci
if errorlevel 1 (popd & goto failed)
popd
echo Setup complete. Edit the root .env privately, then run START-WINDOWS.cmd.
pause
exit /b 0
:failed
echo Setup failed. Read the error above and ask Antigravity to diagnose it.
pause
exit /b 1
