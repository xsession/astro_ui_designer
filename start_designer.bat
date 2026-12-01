@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install Node.js 22 or newer and retry. 1>&2
  exit /b 1
)
node "%~dp0scripts\start_designer.mjs" %*
exit /b %errorlevel%
