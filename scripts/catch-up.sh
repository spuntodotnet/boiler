#!/usr/bin/env bash
# Catches up the code on a stack ALREADY UP — a worker started from a snapshot, whose memory kept the processes but
# whose code is behind (postSnapshotCommand of the Spunto project « Spunto Boiler »).
# The dev servers reload by themselves (Vite, tsc --watch): only a changed lockfile needs `npm ci` and a restart
# of the processes; the builds on :3000 / :3001 are redone in the background if they are behind.
#   bash scripts/catch-up.sh             fast-forwards the branch on its upstream, then syncs
#   bash scripts/catch-up.sh --no-pull   syncs the environment on the checkout as it is
# Diffs from the commit the last start.sh / catch-up.sh noted; failing that, HEAD before the pull.
set -euo pipefail
cd "$(dirname "$0")/.."
SYNCED=$(git rev-parse --git-path spunto-env-synced)
export CATCH_UP_BASE="${CATCH_UP_BASE:-$(cat "$SYNCED" 2>/dev/null || git rev-parse HEAD)}"

if [ "${1:-}" != "--no-pull" ] && git rev-parse -q --verify '@{u}' >/dev/null; then
  git fetch -q
  git merge --ff-only --autostash -q '@{u}'
  # this script may have changed with the pull: run its new version
  exec bash scripts/catch-up.sh --no-pull
fi

changed=$( { git diff --name-only "$CATCH_UP_BASE"; git ls-files -o --exclude-standard; } 2>/dev/null || echo process-compose.yaml)
echo "▸ Spunto Boiler: catching up from ${CATCH_UP_BASE:0:7} to $(git rev-parse --short HEAD) ($(echo "$changed" | grep -c . || true) files)"

if echo "$changed" | grep -qE '(^|/)package(-lock)?\.json$' || echo "$changed" | grep -qx process-compose.yaml; then
  echo "  dependencies or process-compose.yaml changed: npm ci, package rebuilt, full restart"
  bash scripts/start.sh stop >/dev/null
  npm ci --no-audit --no-fund
  npm run build -w @spunto/boiler
fi
# Now: what doesn't run starts, everything answers, the commit is noted. The builds go to the background so the
# starting task doesn't wait: :3000 / :3001 serve the previous ones until the switch.
bash scripts/start.sh --no-build
mkdir -p .serve
setsid nohup bash scripts/start.sh > .serve/build.log 2>&1 < /dev/null &
echo "▸ builds in the background if behind (log: .serve/build.log)"
