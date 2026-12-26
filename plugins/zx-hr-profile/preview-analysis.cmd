@echo off
setlocal
cd /d "%~dp0"
set "HR_ELECTRON=%CD%\..\..\..\zhixun-desktop\apps\desktop\node_modules\electron\dist\electron.exe"
set "ZHIXUN_HR_DATA_DIR=%CD%\data"
set "ZHIXUN_HR_PYTHON=%CD%\data\python\Scripts\python.exe"
set "ZHIXUN_HR_PREVIEW_FALLBACK=0"
set "HR_LAYOUT=inspect"
set "HR_LIVE=0"
set "HR_FACE_PACKAGE="
set "HR_EVIDENCE="
node scripts/build.mjs
if errorlevel 1 goto failed
if /i "%~1"=="--portrait" (
  node scripts/portrait-electron.mjs %2
) else (
  node scripts/portrait-electron.mjs --engine %1
)
if not errorlevel 1 exit /b 0
:failed
echo HR development preview failed. Check docs/analysis-engine.md.
if not "%~1"=="--smoke" pause
exit /b 1
