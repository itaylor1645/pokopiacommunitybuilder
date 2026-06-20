@echo off
setlocal

cd /d "%~dp0"

if not exist node_modules (
  echo Installing app dependencies...
  call npm install
  if errorlevel 1 (
    echo.
    echo Dependency install failed. Press any key to close.
    pause >nul
    exit /b 1
  )
)

echo Starting Pokopia Community Builder...
start "" http://127.0.0.1:5173/
call npm run dev -- --port 5173

echo.
echo App stopped. Press any key to close.
pause >nul
