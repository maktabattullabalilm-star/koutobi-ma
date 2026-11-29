#!/usr/bin/env bash
# Report the release version of the site you are currently on: the version
# Cloudflare is serving, the version in this checkout, and the last recorded
# deploy. Exits non-zero when the live and source versions disagree.
#
#   scripts/site-version.sh [slug] [--no-live] [--url URL]
#
# `slug` defaults to the active client (.env.local link, see use-client.sh).
# The live version is read from the entry JS bundle, which embeds APP_VERSION
# as its only quoted X.Y.Z string. Needs curl for the live check.
set -uo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; }

slug=''
no_live=false
url=''
while [ $# -gt 0 ]; do
  case "$1" in
    --no-live)
      no_live=true
      shift
      ;;
    --url)
      url="${2:-}"
      [ -n "$url" ] || { echo "FAIL: --url needs a value" >&2; exit 2; }
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    -*)
      echo "unknown option: $1" >&2
      exit 2
      ;;
    *)
      if [ -z "$slug" ]; then
        slug="$1"
      else
        echo "unexpected argument: $1" >&2
        exit 2
      fi
      shift
      ;;
  esac
done

# Active client = .env.local symlink target (same rule as status.sh).
if [ -z "$slug" ] && [ -L .env.local ]; then
  slug="$(basename "$(dirname "$(readlink .env.local)")")"
fi
if [ -z "$slug" ]; then
  echo "FAIL: no client selected — set one with: scripts/use-client.sh <slug>" >&2
  exit 2
fi
meta="$root/clients/$slug/meta.json"
if [ ! -f "$meta" ]; then
  echo "FAIL: missing $meta" >&2
  exit 2
fi

source_version="$(node -e 'const s=require("fs").readFileSync(process.argv[1],"utf8");const m=s.match(/APP_VERSION\s*=\s*[\x27"]([^\x27"]+)[\x27"]/);process.stdout.write(m?m[1]:"?")' "$root/src/lib/version.js")"
pkg_version="$(node -e 'process.stdout.write(require(process.argv[1]).version||"?")' "$root/package.json")"
commit="$(git rev-parse --short HEAD 2>/dev/null || echo '?')"

meta_info="$(node - "$meta" <<'NODE'
const fs = require('fs');
const m = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const d = m.deploy || {};
process.stdout.write([m.domain || '', d.last_version || '', d.last_commit || '', d.last_deployed_at || ''].join('|'));
NODE
)"
IFS='|' read -r domain deployed_version deployed_commit deployed_at <<<"$meta_info"
[ -n "$url" ] || url="https://${domain}/"

live_version=''
live_asset=''
if [ "$no_live" = false ] && [ -n "$domain" ]; then
  html="$(curl -fsSL --max-time 15 "$url" 2>/dev/null || true)"
  live_asset="$(printf '%s\n' "$html" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)"
  if [ -n "$live_asset" ]; then
    live_version="$(curl -fsSL --max-time 15 "${url%/}${live_asset}" 2>/dev/null | grep -oE '"[0-9]+\.[0-9]+\.[0-9]+"' | sort -u | head -1 | tr -d '"')"
  fi
fi

echo '== site version =='
if [ -n "$live_version" ]; then
  printf 'live:      %s  (%s)\n' "$live_version" "$url"
elif [ "$no_live" = true ]; then
  printf 'live:      skipped (--no-live)\n'
else
  printf 'live:      unavailable (%s)\n' "$url"
fi
printf 'source:    %s  (src/lib/version.js + package.json)\n' "$source_version"
printf 'git:       %s\n' "$commit"
if [ -n "$deployed_version" ]; then
  printf 'deployed:  %s  (commit %s, %s)\n' "$deployed_version" "$deployed_commit" "$deployed_at"
fi

result='in sync'
code=0
if [ "$source_version" != "$pkg_version" ]; then
  result="MISMATCH: source $source_version != package.json $pkg_version"
  code=1
elif [ -n "$live_version" ] && [ "$live_version" != "$source_version" ]; then
  result="MISMATCH: live $live_version != source $source_version (redeploy or purge the edge cache)"
  code=1
elif [ -n "$deployed_version" ] && [ "$deployed_version" != "$source_version" ]; then
  result="source $source_version is newer than the last deploy ($deployed_version)"
elif [ -z "$live_version" ] && [ "$no_live" = false ]; then
  result="live version unavailable — showing local source and last deploy"
fi
printf 'result:    %s\n' "$result"
exit "$code"
