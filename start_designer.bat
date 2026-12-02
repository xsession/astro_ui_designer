@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install Node.js 22 or newer and retry. 1>&2
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node"') do set "NODE_VERSION=%%v"
if not defined NODE_VERSION (
  echo Could not determine the Node.js version. 1>&2
  exit /b 1
)
for /f "delims=." %%a in ("%NODE_VERSION%") do set "NODE_MAJOR=%%a"
if !NODE_MAJOR! lss 22 (
  echo Node.js 22 or newer is required, found !NODE_VERSION!. 1>&2
  exit /b 1
)

rem One-click start: dependencies are installed automatically the first time
rem (or when node_modules is missing). Pass --install to force a reinstall;
rem every other argument is forwarded to the designer (see --help).
set "FORCE_INSTALL="
set "ARGS="
for %%a in (%*) do (
  if "%%a"=="--install" (set "FORCE_INSTALL=1") else (set "ARGS=!ARGS! %%a")
)
if not exist node_modules set "FORCE_INSTALL=1"
if defined FORCE_INSTALL (
  echo Installing dependencies...
  npm install --no-audit --no-fund || exit /b 1
)

node "%~dp0scripts\start_designer.mjs" !ARGS!
exit /b %errorlevel%
