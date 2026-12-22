@echo off
setlocal
cd /d "%~dp0"
node scripts/compare.mjs
if errorlevel 1 pause
