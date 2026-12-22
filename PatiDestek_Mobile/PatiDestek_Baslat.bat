@echo off
title PatiDestek Baslatici
set "ROOT=%~dp0.."
set "PY=%ROOT%\.venv\Scripts\python.exe"
if not exist "%PY%" (
  echo HATA: Python sanal ortami bulunamadi: %PY%
  pause
  exit /b 1
)
where npx.cmd >nul 2>nul
if errorlevel 1 (
  echo HATA: Node.js / npx bulunamadi.
  pause
  exit /b 1
)
echo Backend baslatiliyor (port 8000)...
start "PatiDestek Backend" /D "%ROOT%\patidestek_backend" cmd /k ""%PY%" -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"
echo Web arayuzu baslatiliyor (port 8081)...
start "PatiDestek Web" /D "%~dp0." cmd /k "npx.cmd expo start --web --port 8081"
echo.
echo Iki pencere acildi. Ikisini de kapatma.
pause
