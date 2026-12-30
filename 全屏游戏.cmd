@echo off
setlocal
set "extra="
if /I "%~1"=="--check" set "extra=--check"
call "%~dp0scripts\windbell.cmd" fullscreen %extra%
exit /b %errorlevel%
