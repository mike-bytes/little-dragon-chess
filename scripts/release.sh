#!/usr/bin/env bash
#
# release.sh - automate the develop -> main release workflow.
#
# What it does:
#   1. Runs preflight checks (repo, tools, auth, branch, clean tree, sync).
#   2. Runs lint, tests and build.
#   3. Pushes develop (with confirmation).
#   4. Creates or reuses the develop -> main pull request.
#   5. Waits for PR checks, then merges with a merge commit (with confirmation).
#   6. Synchronizes main and develop and pushes develop (with confirmation).
#
# Safety: this script never creates or amends commits, never force-pushes,
# never uses squash/rebase merges and never resolves conflicts automatically.
#
# Usage: scripts/release.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PR_TITLE="Merge development updates into main"
PR_CHECK_TIMEOUT_SECONDS="${PR_CHECK_TIMEOUT_SECONDS:-600}"

# State used by the exit handler to report recovery information.
repo_ready=0
branch_sync_started=0
pr_number=""
pr_merged=0

info() { printf '\n==> %s\n' "$*"; }
ok() { printf '  [ok] %s\n' "$*"; }
warn() { printf '  [warn] %s\n' "$*" >&2; }
error() { printf 'error: %s\n' "$*" >&2; }
die() {
  error "$*"
  exit 1
}

on_error() {
  local code=$?
  local line=$1
  error "Unexpected failure (exit $code) at scripts/release.sh:$line."
  error "Inspect the repository state with 'git status' before retrying."
  exit "$code"
}
trap 'on_error $LINENO' ERR

# On failure, report where the repository was left and avoid stranding the user
# on a branch other than develop. Never touches a dirty tree or a merge in
# progress (a conflict merge is intentionally left for manual resolution).
cleanup() {
  local code=$? branch
  trap - EXIT ERR
  if [ "$code" -ne 0 ] && [ "$repo_ready" -eq 1 ]; then
    branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
    if [ "$branch_sync_started" -eq 1 ] && [ -n "$branch" ] && [ "$branch" != "develop" ] &&
      ! git rev-parse -q --verify MERGE_HEAD >/dev/null 2>&1; then
      if [ -z "$(git status --porcelain 2>/dev/null)" ] &&
        git switch develop >/dev/null 2>&1; then
        warn "Returned to 'develop' after the failure (was on '$branch')."
      else
        warn "Repository was left on '$branch'. Switch back with: git switch develop"
      fi
    fi
    if [ "$pr_merged" -eq 1 ]; then
      error "PR #$pr_number was merged, but branch synchronization did not finish."
      error "Complete it manually: git switch main && git pull --ff-only && git switch develop && git pull --ff-only && git merge main && git push origin develop"
    fi
  fi
  exit "$code"
}
trap cleanup EXIT

confirm() {
  local prompt="$1"
  local reply
  if ! read -r -p "$prompt [y/N] " reply; then
    # No interactive input available: treat as declined.
    return 1
  fi
  case "$reply" in
    [yY] | [yY][eE][sS]) return 0 ;;
    *) return 1 ;;
  esac
}

require_command() {
  command -v "$1" >/dev/null 2>&1 ||
    die "$1 is not installed or not on PATH. Install it and retry."
}

pull_ff_only() {
  local branch="$1"
  if ! git pull --ff-only origin "$branch"; then
    die "Could not fast-forward '$branch' from origin/$branch (local branch has diverged). Reconcile it manually; no local changes were discarded."
  fi
}

validate_pr_check_timeout() {
  local configured="$PR_CHECK_TIMEOUT_SECONDS"
  case "$configured" in
    '' | *[!0-9]*)
      die "PR_CHECK_TIMEOUT_SECONDS must be a positive integer (got '$configured')."
      ;;
  esac
  # Normalize leading zeros so arithmetic never treats the value as octal.
  PR_CHECK_TIMEOUT_SECONDS=$((10#$configured))
  if [ "$PR_CHECK_TIMEOUT_SECONDS" -le 0 ]; then
    die "PR_CHECK_TIMEOUT_SECONDS must be a positive integer (got '$configured')."
  fi
}

# Run a command with a timeout. Returns 124 when the timeout expires, otherwise
# the command's own exit status. Implemented in pure Bash (no GNU timeout) so it
# works with macOS's default Bash 3.2.
run_with_timeout() {
  local timeout="$1"
  shift
  local pid elapsed=0 status
  "$@" &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    if [ "$elapsed" -ge "$timeout" ]; then
      kill -TERM "$pid" 2>/dev/null || true
      # Give it a moment to exit, then force it.
      local grace=0
      while kill -0 "$pid" 2>/dev/null && [ "$grace" -lt 5 ]; do
        sleep 1
        grace=$((grace + 1))
      done
      kill -KILL "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
      return 124
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  if wait "$pid"; then
    status=0
  else
    status=$?
  fi
  return "$status"
}

cd "$REPO_ROOT" || die "Cannot enter repository directory: $REPO_ROOT"

# ---------------------------------------------------------------------------
# 1. Preflight checks
# ---------------------------------------------------------------------------
info "Preflight checks"

validate_pr_check_timeout

require_command git
require_command gh
require_command npm

if ! gh auth status >/dev/null 2>&1; then
  die "GitHub CLI is not authenticated. Run 'gh auth login' and retry."
fi
ok "Git, GitHub CLI (authenticated) and npm are available"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  die "$REPO_ROOT is not inside a Git working tree."
fi
if [ ! "$(git rev-parse --show-toplevel)" -ef "$REPO_ROOT" ]; then
  die "This script must run from its own repository ($REPO_ROOT)."
fi
if ! git remote get-url origin >/dev/null 2>&1; then
  die "The repository has no 'origin' remote configured."
fi
repo_ready=1
ok "Running inside $REPO_ROOT"

if git rev-parse -q --verify MERGE_HEAD >/dev/null; then
  die "A merge is already in progress. Finish or abort it ('git merge --abort') first."
fi

current_branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$current_branch" != "develop" ]; then
  die "Current branch is '$current_branch'. Switch to 'develop' ('git switch develop') and retry."
fi
ok "Current branch is develop"

if [ -n "$(git status --porcelain)" ]; then
  error "Working tree is not clean (staged, unstaged or untracked changes):"
  git status --short >&2
  die "Commit, stash or discard your changes before releasing."
fi
ok "Working tree is clean"

info "Fetching origin"
git fetch --prune origin

git rev-parse --verify --quiet refs/remotes/origin/develop >/dev/null ||
  die "Remote branch origin/develop does not exist."
git rev-parse --verify --quiet refs/remotes/origin/main >/dev/null ||
  die "Remote branch origin/main does not exist."

if [ "$(git rev-parse develop)" != "$(git rev-parse origin/develop)" ]; then
  counts="$(git rev-list --left-right --count develop...origin/develop)"
  ahead="${counts%%[[:space:]]*}"
  behind="${counts##*[[:space:]]}"
  error "Local develop and origin/develop are out of sync (ahead $ahead, behind $behind)."
  die "Run 'git pull --ff-only' or push/pull manually so both branches match, then retry."
fi
ok "Local develop is synchronized with origin/develop"

# ---------------------------------------------------------------------------
# 2. Project verification
# ---------------------------------------------------------------------------
run_check() {
  local label="$1"
  shift
  info "$label"
  if ! "$@"; then
    die "$label failed. Aborting release; nothing has been pushed."
  fi
  ok "$label passed"
}

run_check "Linting (npm run lint)" npm run lint
run_check "Tests (node --test test/*.test.js)" node --test test/*.test.js
run_check "Build (npm run build)" npm run build

# ---------------------------------------------------------------------------
# 3. Push development branch
# ---------------------------------------------------------------------------
commit_count="$(git rev-list --count origin/main..develop)"
if [ "$commit_count" -eq 0 ]; then
  die "develop has no commits that are not already in main. Nothing to release."
fi

info "Commits to release ($commit_count, origin/main..develop)"
git log --no-decorate --format='  %h %s' origin/main..develop

if ! confirm "Push develop to origin?"; then
  info "Push declined. Nothing was pushed."
  exit 0
fi
git push origin develop
ok "Pushed develop to origin"

# ---------------------------------------------------------------------------
# 4. Create or reuse the pull request
# ---------------------------------------------------------------------------
info "Preparing pull request develop -> main"

pr_number="$(gh pr list --base main --head develop --state open --json number --jq '.[0].number // empty')"
if [ -n "$pr_number" ]; then
  pr_meta="$(gh pr view "$pr_number" --json baseRefName,headRefName,url --jq '.baseRefName + "\t" + .headRefName + "\t" + .url')"
  IFS=$'\t' read -r pr_base pr_head pr_url <<< "$pr_meta"
  if [ "$pr_base" != "main" ] || [ "$pr_head" != "develop" ]; then
    die "Open PR #$pr_number is '$pr_head' -> '$pr_base', not 'develop' -> 'main'. Refusing to reuse it."
  fi
  ok "Reusing open PR #$pr_number"
else
  pr_body="$(
    printf 'Merges `develop` into `main`.\n\n### Commits\n\n'
    git log --no-decorate --format='- %s (%h)' origin/main..develop
  )"
  pr_url="$(gh pr create --base main --head develop --title "$PR_TITLE" --body "$pr_body")"
  pr_number="$(gh pr view "$pr_url" --json number --jq '.number')"
  ok "Created PR #$pr_number"
fi

printf '  PR: #%s %s\n' "$pr_number" "$pr_url"

# ---------------------------------------------------------------------------
# 5. Verify checks and request merge approval
# ---------------------------------------------------------------------------
check_count="$(gh pr view "$pr_number" --json statusCheckRollup --jq '(.statusCheckRollup // []) | length')"
case "$check_count" in
  '' | *[!0-9]*) die "Could not determine the PR check status. Nothing was merged." ;;
esac
if [ "$check_count" -gt 0 ]; then
  info "Waiting for $check_count check(s) on PR #$pr_number (timeout: ${PR_CHECK_TIMEOUT_SECONDS}s)"
  watch_status=0
  run_with_timeout "$PR_CHECK_TIMEOUT_SECONDS" gh pr checks "$pr_number" --watch --interval 10 ||
    watch_status=$?
  if [ "$watch_status" -eq 124 ]; then
    warn "Timed out after ${PR_CHECK_TIMEOUT_SECONDS}s waiting for PR checks."
    warn "PR #$pr_number was left open and has NOT been merged: $pr_url"
    warn "Check the PR status on GitHub, then rerun scripts/release.sh to continue."
    exit 1
  fi
  if [ "$watch_status" -ne 0 ]; then
    warn "The check watch exited unsuccessfully; re-checking the current status."
  fi
  # Always confirm the final state: never merge on pending, failed or unknown checks.
  if checks_output="$(gh pr checks "$pr_number" 2>&1)"; then
    ok "All PR checks completed successfully"
  else
    checks_status=$?
    printf '%s\n' "$checks_output" >&2
    case "$checks_status" in
      8) die "PR checks are still pending (the watch was interrupted?). Nothing was merged." ;;
      1) die "At least one PR check failed. Fix it on develop and rerun; nothing was merged." ;;
      *) die "Could not confirm PR check results (gh exited $checks_status). Nothing was merged." ;;
    esac
  fi
else
  warn "No checks are reported for this PR; continuing without waiting."
fi

info "Release summary"
printf '  Title:   %s\n' "$(gh pr view "$pr_number" --json title --jq '.title')"
printf '  URL:     %s\n' "$pr_url"
printf '  Commits:\n'
git log --no-decorate --format='    %h %s' origin/main..develop
printf '  Checks:\n'
checks_output="$(gh pr checks "$pr_number" 2>&1 || true)"
if [ -n "$checks_output" ]; then
  printf '%s\n' "$checks_output" | sed 's/^/    /'
else
  printf '    (no checks reported)\n'
fi

if ! confirm "Merge PR #$pr_number into main with a merge commit?"; then
  info "Merge declined. PR #$pr_number remains open: $pr_url"
  exit 0
fi

if ! gh pr merge "$pr_number" --merge; then
  merge_state="$(gh pr view "$pr_number" --json state --jq '.state' 2>/dev/null || true)"
  if [ "$merge_state" != "MERGED" ]; then
    die "Failed to merge PR #$pr_number (state: ${merge_state:-unknown}). Resolve it on GitHub and rerun the script."
  fi
  warn "gh reported an error, but PR #$pr_number is merged; continuing with synchronization."
else
  merge_state="$(gh pr view "$pr_number" --json state --jq '.state' 2>/dev/null || true)"
  if [ "$merge_state" != "MERGED" ]; then
    die "gh pr merge returned success, but PR #$pr_number is not merged (state: ${merge_state:-unknown}). If it is queued, finish it on GitHub and rerun."
  fi
fi
pr_merged=1
ok "Merged PR #$pr_number with a merge commit"

# ---------------------------------------------------------------------------
# 6. Synchronize branches
# ---------------------------------------------------------------------------
info "Synchronizing local branches"
git fetch --prune origin
branch_sync_started=1
git switch main
pull_ff_only main
git switch develop
pull_ff_only develop

info "Merging main into develop"
if ! git merge main --no-edit; then
  if [ -n "$(git diff --name-only --diff-filter=U)" ]; then
    error "Merge conflict while merging main into develop:"
    git status --short >&2
    error "Resolve the conflicts manually, then run:"
    error "  git add <resolved files> && git commit"
    error "  git push origin develop"
    error "Or abort the merge with: git merge --abort"
    exit 1
  fi
  die "Failed to merge main into develop. Check 'git status' and retry."
fi
ok "main merged into develop"

if ! confirm "Push synchronized develop to origin?"; then
  info "Push declined. develop is merged locally but not pushed."
  info "Push it later with: git push origin develop"
  exit 0
fi
git push origin develop
ok "Pushed synchronized develop to origin"

info "Verifying branch state"
git fetch --prune origin
main_sha="$(git rev-parse origin/main)"
develop_sha="$(git rev-parse origin/develop)"
local_main="$(git rev-parse main)"
local_develop="$(git rev-parse develop)"
sync_ok=1

if [ "$local_main" != "$main_sha" ]; then
  warn "Local main ($local_main) is not synchronized with origin/main ($main_sha)."
  sync_ok=0
fi
if [ "$local_develop" != "$develop_sha" ]; then
  warn "Local develop ($local_develop) is not synchronized with origin/develop ($develop_sha)."
  sync_ok=0
fi

if git merge-base --is-ancestor origin/main origin/develop; then
  ahead="$(git rev-list --count origin/main..origin/develop)"
  ok "origin/main is contained in origin/develop ($ahead commit(s) ahead, expected after a merge commit)"
else
  warn "origin/main is NOT an ancestor of origin/develop; the release merge is incomplete."
  sync_ok=0
fi

if [ "$sync_ok" -eq 1 ]; then
  info "Release complete"
else
  error "Release is INCOMPLETE: local and remote branches are not fully synchronized."
  error "Nothing was discarded. Inspect with 'git status' and 'git log --oneline --graph --all -20', then reconcile manually."
  exit 1
fi
