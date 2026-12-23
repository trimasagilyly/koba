#!/bin/sh
# Starts PoliSim on macOS and Linux. The first start installs what is missing.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js was not found. Install the LTS version from https://nodejs.org"; exit 1; }
exec node cli/app.ts start "$@"
