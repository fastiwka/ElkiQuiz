@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Ёлки-квиз — сервер для телефонов
color 1F
where node >nul 2>nul
if errorlevel 1 (
  echo Установите Node.js LTS с https://nodejs.org/ и снова запустите этот файл.
  pause
  exit /b 1
)
if not exist "node_modules\qrcode-terminal\vendor\QRCode\index.js" set "QUIZ_INSTALL=1"
if not exist "node_modules\ws\index.js" set "QUIZ_INSTALL=1"
if defined QUIZ_INSTALL (
  call npm ci --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
py -3 -c "import tkinter" >nul 2>nul
if not errorlevel 1 (
  py -3 server.pyw
  if errorlevel 1 pause
  exit /b
)
echo.
echo   Ёлки-квиз    ^|    Подключение телефонов
echo.
echo   В браузере откроется панель с QR-кодом для игроков.
echo   Чтобы остановить сервер, закройте это окно.
echo.
node server.cjs --open
if errorlevel 1 pause
