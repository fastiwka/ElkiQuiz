@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Ёлки-квиз — сервер для телефонов
color 1F
if not exist "runtime\win-x64\node.exe" (
  echo Распакуйте ZIP игры целиком вместе с папкой runtime.
  pause
  exit /b 1
)
set "QUIZ_NODE=%CD%\runtime\win-x64\node.exe"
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
"runtime\win-x64\node.exe" server.cjs --folder --open
if errorlevel 1 pause
