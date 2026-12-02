#!/usr/bin/env bash
# Starts Spunto Boiler on a Spunto worker (postStartCommand of the Spunto project « Spunto Boiler »): the processes
# of process-compose.yaml under a process-compose daemon —
#   :3000  the site's BUILD (boiler.spunto.net as production serves it): the link to give the human who tests
#   :3001  the example's BUILD (examples/carnet)
#   :5173  the site in dev, :5174 the example in dev (Vite, hot reload): for whoever iterates
# Idempotent: restarts nothing that runs, rebuilds a build only when the CONTENT of its sources changed (built in
# place, copied to .serve/<app>/<a|b>, switched, its process restarted: the page keeps working during the build,
# a failed build leaves the previous one), and waits for every process to answer.
#   bash scripts/start.sh               logs: pc attach, or pc process logs <process>
#   bash scripts/start.sh --no-build    without refreshing the builds (serves the last ones, even late)
#   bash scripts/start.sh restart
#   bash scripts/start.sh stop
set -euo pipefail
cd "$(dirname "$0")/.."
PC=scripts/pc
sudo -n ln -sf "$PWD/scripts/pc" /usr/local/bin/pc 2>/dev/null || true

up() { "$PC" process list >/dev/null 2>&1; }
ready() {
  "$PC" process list -o json 2>/dev/null | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try { process.exit(JSON.parse(s).every((p) => !p.has_ready_probe || p.is_ready === "Ready") ? 0 : 1) }
      catch { process.exit(1) }
    })'
}
PORTS=(3000 3001 5173 5174)
busy() { for port in "${PORTS[@]}"; do (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null && return 0; done; return 1; }
# `pc down` returns before the processes are gone: wait for the ports to be free
down() { if up; then "$PC" down >/dev/null; fi; for _ in $(seq 1 15); do busy || break; sleep 1; done; }

BUILD=1
case "${1:-start}" in
  stop) down; echo "▸ Spunto Boiler stopped"; exit 0 ;;
  restart) down ;;
  start) ;;
  --no-build) BUILD=0 ;;
  *) echo "usage: bash scripts/start.sh [start|restart|stop|--no-build]" >&2; exit 2 ;;
esac

# dependencies missing (a worker made before the install script): install first
[ -d node_modules ] && [ -f packages/boiler/dist/index.js ] || bash scripts/init.sh

# Fingerprint of the CONTENT git tracks in some sources (committed, modified, or new and not ignored), never dates.
fingerprint() {
  { git ls-tree -r HEAD -- "$@"; git diff HEAD -- "$@"
    git ls-files -o --exclude-standard -z -- "$@" | xargs -0r sha1sum; } | sha1sum | cut -c1-40
}
SOURCES_site=(packages/boiler site package-lock.json)
SOURCES_example=(packages/boiler examples/carnet package-lock.json)
DIR_site=site
DIR_example=examples/carnet
stale() { local app=$1 v="SOURCES_$1[@]"; [ "$(cat ".serve/$app/current/sources" 2>/dev/null)" != "$(fingerprint "${!v}")" ]; }

# Builds one app in place (vite build writes its dist/), copies it into the slot that doesn't serve, switches
# .serve/<app>/current, and restarts its process if it runs.
build() {
  local app=$1 v="SOURCES_$1[@]" d="DIR_$1"
  local dir=${!d} slot=a
  [ "$(readlink ".serve/$app/current" 2>/dev/null)" = a ] && slot=b
  echo "▸ building $app (into .serve/$app/$slot; the current build serves meanwhile)"
  local sources; sources="$(fingerprint "${!v}")"   # before: a change during the build leaves it stale
  (cd "$dir" && npx vite build --logLevel warn)
  rm -rf ".serve/$app/$slot" && mkdir -p ".serve/$app/$slot"
  cp -r "$dir/dist" ".serve/$app/$slot/dist"
  [ ! -d "$dir/content" ] || cp -r "$dir/content" ".serve/$app/$slot/content"   # read at run time (the example)
  printf '%s\n' "$sources" > ".serve/$app/$slot/sources"
  ln -sfn "$slot" ".serve/$app/current.tmp" && mv -T ".serve/$app/current.tmp" ".serve/$app/current"
  if up; then "$PC" process restart "$app" >/dev/null; sleep 1; fi
}

mkdir -p .serve/site .serve/example
# One build at a time, the one scripts/catch-up.sh starts in the background included.
if [ "$BUILD" = 1 ] && { stale site || stale example || [ ! -e .serve/site/current ]; }; then
  exec 9>.serve/lock
  flock 9
  if stale site || stale example; then
    npm run build -w @spunto/boiler >/dev/null    # the builds import the package's dist/
    ! stale site || build site
    ! stale example || build example
  fi
  flock -u 9
fi

if ! up; then
  for port in "${PORTS[@]}"; do fuser -k -TERM "$port/tcp" >/dev/null 2>&1 || true; done
  for _ in $(seq 1 15); do busy || break; sleep 1; done
  rm -f "$HOME/.process-compose/pc.sock"
  "$PC" up -D -f process-compose.yaml -L "$HOME/.process-compose/process-compose.log"
fi

for _ in $(seq 1 180); do ready && break; sleep 1; done
if ! ready; then
  echo "✗ Spunto Boiler didn't start: pc attach, or pc process logs <process>" >&2
  "$PC" process list >&2 || true
  exit 1
fi
# the commit the environment matches: where scripts/catch-up.sh diffs from
git rev-parse HEAD > "$(git rev-parse --git-path spunto-env-synced)" 2>/dev/null || true
url() { if [ -n "${WORKER_SLUG:-}" ]; then echo "https://$WORKER_SLUG-$1.${BASE_DOMAIN:-spunto.net}"; else echo "http://localhost:$1"; fi; }
for app in site example; do ! stale "$app" || echo "⚠ the $app build is behind the code: bash scripts/start.sh"; done
echo "▸ Spunto Boiler up — to test (the builds): site $(url 3000)/  ·  example $(url 3001)/"
echo "  to iterate (dev): site $(url 5173)/  ·  example $(url 5174)/   (pc attach for the logs)"
