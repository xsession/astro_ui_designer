@echo off
rem Start Universal UI Designer as a desktop app (Electron).
rem
rem   start_electron.bat              start the desktop app
rem   start_electron.bat --install    reinstall dependencies first
rem   start_electron.bat --smoke-test start, check the window loads, then quit
rem
rem Dependencies (Electron) are installed automatically the first time.
rem Every other argument is passed to Electron. Set ASTRO_UI_DESIGNER_DESKTOP_PORT
rem to change the local port the desktop app uses (default 18766).
setlocal EnableDelayedExpansion
cd /d "%~dp0"

for %%a in (%*) do (
  if /i "%%~a"=="--help" goto :help
  if /i "%%~a"=="-h" goto :help
  if /i "%%~a"=="/?" goto :help
)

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

rem Split off --install; keep every other argument for Electron.
set "FORCE_INSTALL="
set "ARGS="
for %%a in (%*) do (
  if /i "%%~a"=="--install" (set "FORCE_INSTALL=1") else (set "ARGS=!ARGS! %%a")
)
if not exist "node_modules\electron\cli.js" set "FORCE_INSTALL=1"
if defined FORCE_INSTALL (
  where npm >nul 2>nul
  if errorlevel 1 (
    echo npm is required to install Electron. Install Node.js with npm and retry. 1>&2
    exit /b 1
  )
  echo Installing dependencies ^(Electron is downloaded once, about 100 MB^)...
  call npm install --no-audit --no-fund || exit /b 1
)
rem A finished Electron download leaves path.txt next to cli.js; rerun the download if it was interrupted.
if not exist "node_modules\electron\path.txt" (
  echo Downloading the Electron runtime...
  node "node_modules\electron\install.js" || exit /b 1
)

node "%~dp0scripts\start_designer.mjs" --desktop !ARGS!
exit /b %errorlevel%

:help
for /f "usebackq tokens=* delims=" %%l in (`findstr /b /c:"rem   " /c:"rem Dep" /c:"rem Every" /c:"rem to change" "%~f0"`) do (
  set "LINE=%%l"
  echo !LINE:~4!
)
exit /b 0
