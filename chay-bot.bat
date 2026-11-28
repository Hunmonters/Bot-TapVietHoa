@echo off
chcp 65001 >nul
title Bot Discord - Tap Viet Hoa Game
cd /d "%~dp0"
echo ===================================================
echo   Dang khoi dong Bot Discord Tap Viet Hoa Game...
echo ===================================================
node dist/index.js
echo.
echo Bot da dung hoat dong. Nhan phim bat ky de dong cua so...
pause >nul
