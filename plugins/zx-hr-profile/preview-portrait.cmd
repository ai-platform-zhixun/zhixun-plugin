@echo off
call "%~dp0preview-analysis.cmd" --portrait %1
exit /b %errorlevel%
