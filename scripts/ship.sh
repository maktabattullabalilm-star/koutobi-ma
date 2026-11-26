#!/usr/bin/env bash
# Ship one client end-to-end: validate + verify + build + deploy, then push the
# matching code to that client's git remote — so the running site and its repo
# never drift apart.
#
#   scripts/ship.sh <slug> [-m "commit message"] [-b branch] \
#                          [--skip-verify] [--no-push] [--dry-run]
#
# The deploy builds the working tree, but `git push` only sends commits — so
# shipping a dirty tree would desync site and repo. This refuses to run with
# uncommitted changes unless you pass -m, which commits everything first.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

usage() {
  sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
}

slug=''
message=''
branch=''
skip_verify=false
no_push=false
dry_run=false

while [ $# -gt 0 ]; do
  case "$1" in
    -m | --message)
      message="${2:-}"
      shift 2
      ;;
    -b | --branch)
      branch="${2:-}"
      shift 2
      ;;
    --skip-verify)
      skip_verify=true
      shift
      ;;
    --no-push)
      no_push=true
      shift
      ;;
    --dry-run)
      dry_run=true
      shift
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

if [ -z "$slug" ]; then
  usage >&2
  exit 2
fi

cd "$root"

# Resolve the client first (fails early with a clear message if it's misconfigured).
envfile="$("$root/scripts/client-env.sh" "$slug" path)"
meta="$root/clients/$slug/meta.json"

# Git remote for this client: meta.github.remote wins, else the slug.
remote="$slug"
if [ -f "$meta" ]; then
  remote="$(node -e 'const m=require(process.argv[1]);process.stdout.write((m.github&&m.github.remote)||process.argv[2])' "$meta" "$slug" 2>/dev/null || echo "$slug")"
fi
if ! git remote get-url "$remote" >/dev/null 2>&1; then
  echo "FAIL: no git remote named '$remote' for client '$slug'." >&2
  echo "  add one with:  git remote add $slug <git-url>" >&2
  echo "  or set meta.github.remote in $meta" >&2
  exit 1
fi
remote_url="$(git remote get-url "$remote")"

# Branch to push (defaults to the current branch, or main when detached).
if [ -z "$branch" ]; then
  branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo main)"
  [ "$branch" = "HEAD" ] && branch="main"
fi

# Keep the deploy and the push in sync: commit everything, or refuse. A dry run
# never deploys or pushes, so it skips both.
if ! $dry_run; then
  if [ -n "$message" ]; then
    git add -A
    if git diff --cached --quiet; then
      echo "note: nothing to commit — working tree already matches HEAD"
    else
      git commit -m "$message"
    fi
  elif [ -n "$(git status --porcelain)" ]; then
    echo "FAIL: uncommitted changes — a deploy builds the working tree but 'git push'" >&2
    echo "      only sends commits, so the site and the repo would diverge." >&2
    echo "      Commit first, or re-run with:  scripts/ship.sh $slug -m \"your message\"" >&2
    echo >&2
    git status --short >&2
    exit 1
  fi
fi

echo "== ship: $slug =="
echo "   branch: $branch  ->  $remote ($remote_url)"
echo

# One source of truth for the deploy: delegate to deploy.sh.
deploy_args=("$slug")
$skip_verify && deploy_args+=(--skip-verify)
$dry_run && deploy_args+=(--dry-run)
bash "$root/scripts/deploy.sh" "${deploy_args[@]}"

if $dry_run; then
  echo "DRY RUN: would push '$branch' to '$remote'."
  exit 0
fi

if $no_push; then
  echo "Skipped push (--no-push). Push manually with:  git push $remote $branch"
  exit 0
fi

echo
echo "== push: $branch -> $remote =="
git push "$remote" "$branch"

echo
echo "Shipped '$slug': deployed and pushed to $remote/$branch."
