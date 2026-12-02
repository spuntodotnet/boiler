#!/usr/bin/env bash
# Claude Code's « Stop » hook (.claude/settings.json): at the end of every turn of an agent on a Spunto worker, the
# builds the human who tests opens are brought up to date if they are behind the code (scripts/start.sh, which
# does nothing when they are current). When the task goes to review, the links given serve what was just done.
# Outside a Spunto worker (no WORKER_SLUG), nothing.
#
# A failure goes back to the agent (code 2: it sees the end of the log and carries on), once: if it fails again
# on the next turn (stop_hook_active), the agent is let go rather than looping.
set -uo pipefail
[ -n "${WORKER_SLUG:-}" ] || exit 0
input="$(cat)"
cd "$(dirname "$0")/.."
log="$(git rev-parse --git-path spunto-stop-hook.log)"
bash scripts/start.sh > "$log" 2>&1 && exit 0
if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  echo "⚠ the builds served to the human could not be updated: $log" >&2
  exit 0
fi
{ echo "The builds served to the human could not be updated (scripts/start.sh, log: $log). End of the log:"
  tail -40 "$log"; } >&2
exit 2
