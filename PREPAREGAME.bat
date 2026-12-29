@echo off
setlocal
chcp 65001 >nul
title Ёлки-квиз — подготовка игры
pushd "%~dp0" || goto failed

where node >nul 2>nul
if errorlevel 1 (
  echo Установите Node.js LTS с https://nodejs.org/ и снова запустите PREPAREGAME.bat.
  goto failed
)

node pack.cjs --if-changed
if errorlevel 1 goto failed

start "" "%CD%\Ёлки-квиз.html"
if errorlevel 1 (
  echo Игра собрана. Откройте Ёлки-квиз.html вручную.
  pause
  exit /b 1
)
popd
exit /b 0

:failed
echo Не удалось подготовить игру. Проверьте сообщение выше.
pause
exit /b 1
