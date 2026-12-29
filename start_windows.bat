@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (set "PY=python") else (set "PY=py")
%PY% -m pip install -r requirements.txt
if errorlevel 1 goto fail
%PY% app.py
:fail
pause
