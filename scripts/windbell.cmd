@echo off
setlocal
chcp 65001 >nul
title Windbell Plains
set "mode="
if /I "%~1"=="fullscreen" set "mode=--fullscreen"
set "check="
if /I "%~2"=="--check" set "check=--check"
set "runtime="
for %%N in (node.exe) do set "runtime=%%~$PATH:N"
if exist "%~dp0..\runtime\node.exe" set "runtime=%~dp0..\runtime\node.exe"
if not defined runtime goto :noRuntime
"%runtime%" -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<22||(a===22&&b<18))process.exit(1)"
if errorlevel 1 goto :noRuntime
"%runtime%" "%~dp0play-local.mjs" %mode% %check%
if errorlevel 1 goto :failed
exit /b 0
:noRuntime
echo 请使用 Node.js 22.18 或更高版本。也可以把 node.exe 放入游戏目录的 runtime 文件夹。
:failed
if not defined check pause
exit /b 1
