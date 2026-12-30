@echo off
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel%==0 (
  python start_server.py
) else (
  py start_server.py
)
pause
