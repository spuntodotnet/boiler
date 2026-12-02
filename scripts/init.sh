#!/usr/bin/env bash
# Installs Spunto Boiler on a fresh worker (postCreateCommand of the Spunto project « Spunto Boiler »): the
# workspace's dependencies, the package compiled once (the site and the example import its dist/), and
# process-compose (which runs everything: scripts/start.sh). Safe to run again.
#   bash scripts/init.sh
set -euo pipefail
cd "$(dirname "$0")/.."
echo "▸ Spunto Boiler: installing ($(pwd))"
npm ci --no-audit --no-fund
npm run build -w @spunto/boiler
scripts/pc version >/dev/null                # installs process-compose if missing
echo "▸ Spunto Boiler installed. Start: bash scripts/start.sh"
