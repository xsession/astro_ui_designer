#!/bin/sh
set -eu
if ! command -v node >/dev/null 2>&1; then
  echo 'Node.js is required. Install Node.js 22 or newer and retry.' >&2
  exit 1
fi
project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$project_dir/scripts/start_designer.mjs" "$@"
