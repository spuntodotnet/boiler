#!/usr/bin/env bash
# The whole path of a new app, as a stranger takes it: both packages packed as npm would publish them, the app
# created by the packed create-boiler, installed (with the packed @spunto/boiler instead of the registry's), built,
# started and answered over HTTP. After `npm run build`; CI runs it on every PR.
#   bash packages/create-boiler/test/scaffold.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
work=$(mktemp -d)
server=
trap '[ -n "$server" ] && kill "$server"; rm -rf "$work"' EXIT

npm pack -w @spunto/boiler -w @spunto/create-boiler --pack-destination "$work" --silent >/dev/null
cd "$work"
create=$(ls "$work"/spunto-create-boiler-*.tgz)
npm exec --yes --package="$create" -- create-boiler "My App" --no-install --no-git
cd "My App"
test "$(node -p 'require("./package.json").name')" = my-app
test -f .gitignore && test -f .dockerignore && test ! -e node_modules
npm pkg set "dependencies.@spunto/boiler=file:$(ls "$work"/spunto-boiler-*.tgz)"
npm install --no-audit --no-fund
npm run typecheck
npm run build
# node itself rather than `npm start`, whose child would outlive a kill
PORT=3999 node node_modules/@spunto/boiler/dist/bin/boiler.js start &
server=$!
for _ in $(seq 1 30); do curl -sf localhost:3999/healthz >/dev/null && break; sleep 1; done
check() { code=$(curl -s -o /dev/null -w '%{http_code}' "$1"); echo "$1 → $code"; [ "$code" = "$2" ]; }
check localhost:3999/ 200
check localhost:3999/api/hello/you 200
check localhost:3999/api/hello/ 404
check localhost:3999/api/docs 200
check localhost:3999/api/openapi.json 200
check localhost:3999/nope 404
curl -s localhost:3999/ | grep -q '<title>my-app</title>'
curl -s localhost:3999/ | grep -q 'Clicked <!-- -->0<!-- --> times'
echo "✔ create-boiler: a new app builds and answers"
