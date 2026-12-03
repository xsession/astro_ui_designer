#!/bin/sh
# Start Universal UI Designer as a desktop app (Electron).
#
#   ./start_electron.sh              start the desktop app
#   ./start_electron.sh --install    reinstall dependencies first
#   ./start_electron.sh --smoke-test start, check the window loads, then quit
#
# Dependencies (Electron) are installed automatically the first time.
# Every other argument is passed to Electron. Set ASTRO_UI_DESIGNER_DESKTOP_PORT
# to change the local port the desktop app uses (default 18766).
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$project_dir"

for arg in "$@"; do
  case "$arg" in
    -h|--help)
      sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo 'Node.js is required. Install Node.js 22 or newer and retry.' >&2
  exit 1
fi
node_major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$node_major" -lt 22 ]; then
  echo "Node.js 22 or newer is required, found $(node -v)." >&2
  exit 1
fi

# Split off --install; keep every other argument for Electron.
force_install=0
for arg in "$@"; do
  shift
  if [ "$arg" = "--install" ]; then force_install=1; else set -- "$@" "$arg"; fi
done

if [ ! -f node_modules/electron/cli.js ]; then force_install=1; fi
if [ "$force_install" = 1 ]; then
  if ! command -v npm >/dev/null 2>&1; then
    echo 'npm is required to install Electron. Install Node.js with npm and retry.' >&2
    exit 1
  fi
  echo 'Installing dependencies (Electron is downloaded once, about 100 MB)...'
  npm install --no-audit --no-fund
fi
# A finished Electron download leaves path.txt next to cli.js; rerun the download if it was interrupted.
if [ ! -f node_modules/electron/path.txt ]; then
  echo 'Downloading the Electron runtime...'
  node node_modules/electron/install.js
fi

# Linux: Chromium's sandbox needs either unprivileged user namespaces or a
# root-owned setuid chrome-sandbox. Without both, Electron aborts at startup.
if [ "$(uname -s)" = "Linux" ]; then
  no_sandbox=0
  for arg in "$@"; do [ "$arg" = "--no-sandbox" ] && no_sandbox=1; done
  sandbox=node_modules/electron/dist/chrome-sandbox
  userns_blocked=0
  if [ -r /proc/sys/kernel/apparmor_restrict_unprivileged_userns ] && [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns)" = 1 ]; then userns_blocked=1; fi
  if [ -r /proc/sys/kernel/unprivileged_userns_clone ] && [ "$(cat /proc/sys/kernel/unprivileged_userns_clone)" = 0 ]; then userns_blocked=1; fi
  if [ "$no_sandbox" = 0 ] && [ "$userns_blocked" = 1 ] && [ -f "$sandbox" ] && ! { [ "$(stat -c %u "$sandbox")" = 0 ] && [ -u "$sandbox" ]; }; then
    electron_bin="$project_dir/node_modules/electron/dist/electron"
    echo 'Electron cannot start its Chromium sandbox: this system blocks unprivileged user namespaces.' >&2
    echo 'Fix it once with ONE of these, then run ./start_electron.sh again:' >&2
    echo '' >&2
    echo '  1. Allow user namespaces for this Electron (works on any drive; Ubuntu 23.10+ AppArmor):' >&2
    printf '%s\n' "     printf 'abi <abi/4.0>,\\ninclude <tunables/global>\\nprofile astro-ui-designer-electron \"%s\" flags=(unconfined) {\\n  userns,\\n}\\n' \"$electron_bin\" | sudo tee /etc/apparmor.d/astro-ui-designer-electron >/dev/null && sudo apparmor_parser -r /etc/apparmor.d/astro-ui-designer-electron" >&2
    case "$(stat -f -c %T "$project_dir" 2>/dev/null)" in
      fuseblk|ntfs*|vfat|msdos|exfat|fuse*) ;; # these drives cannot hold a root-owned setuid file
      *) echo '' >&2
         echo '  2. Make the sandbox helper setuid root:' >&2
         echo "     sudo chown root:root \"$project_dir/$sandbox\" && sudo chmod 4755 \"$project_dir/$sandbox\"" >&2 ;;
    esac
    echo '' >&2
    echo 'Or start without the Chromium sandbox (the app only loads its own local pages):' >&2
    echo '  ./start_electron.sh --no-sandbox' >&2
    exit 1
  fi
fi

exec node "$project_dir/scripts/start_designer.mjs" --desktop "$@"
