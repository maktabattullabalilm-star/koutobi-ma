#!/usr/bin/env bash
# One-glance status: app version, active client, git state, last deploy.
#
#   scripts/status.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

pkg_version="$(node -p "require('./package.json').version" 2>/dev/null || echo '?')"
ui_version="$(
  node -e "const s=require('fs').readFileSync('src/lib/version.js','utf8');const m=s.match(/APP_VERSION\s*=\s*'([^']+)'/);process.stdout.write(m?m[1]:'?')" 2>/dev/null || echo '?'
)"

echo "== status =="
if [ "$pkg_version" = "$ui_version" ]; then
  echo "version:       $pkg_version"
else
  echo "version:       package.json $pkg_version != version.js $ui_version   (MISMATCH — run npm run check:version)"
fi

# Active client = the .env.local link that dev/build read (scripts/use-client.sh).
active=''
local_link="$root/.env.local"
if [ -L "$local_link" ]; then
  target="$(readlink "$local_link")"
  active="$(basename "$(dirname "$target")")"
  echo "active client: $active   (.env.local -> $target)"
elif [ -e "$local_link" ]; then
  echo "active client: (real .env.local file, not a client link)"
else
  echo "active client: (none — dev reads .env; set one with: scripts/use-client.sh <slug>)"
fi

branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '?')"
changed="$(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
if [ "$changed" -eq 0 ]; then
  echo "git:           $branch — clean"
else
  echo "git:           $branch — $changed uncommitted change(s)"
fi

if [ -n "$(git remote 2>/dev/null)" ]; then
  echo "remotes:"
  for r in $(git remote); do
    printf '                 %-10s %s\n' "$r" "$(git remote get-url "$r")"
  done
fi

# Last deploy recorded for the active client (written by scripts/deploy.sh).
if [ -n "$active" ] && [ -f "$root/clients/$active/meta.json" ]; then
  node -e 'const m=require(process.argv[1]);const d=m.deploy||{};process.stdout.write("last deploy:   "+(d.last_version||"?")+"  "+(d.last_commit||"?")+"  "+(d.last_deployed_at||"?")+"\n")' "$root/clients/$active/meta.json"
fi

client_count=0
[ -d "$root/clients" ] && client_count="$(find "$root/clients" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | wc -l | tr -d ' ')"
echo "clients:       $client_count   (list with: npm run clients)"

if [ -n "$active" ]; then
  echo
  echo "ship it:       scripts/ship.sh $active"
fi
