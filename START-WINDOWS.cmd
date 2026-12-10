@echo off
cd /d "%~dp0"
if not exist backend\.venv\Scripts\python.exe (echo Run SETUP-WINDOWS.cmd first. & pause & exit /b 1)
if not exist frontend\node_modules (echo Run SETUP-WINDOWS.cmd first. & pause & exit /b 1)
start "TripDNA Backend" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe app.py"
start "TripDNA Frontend" /D "%~dp0frontend" cmd /k "npm run dev -- --host 127.0.0.1 --port 3000 --strictPort"
echo Open http://localhost:3000 after the frontend terminal reports ready.
echo Keep both terminal windows open. Close both windows to stop the website.
pause
