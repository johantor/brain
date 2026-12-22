#!/usr/bin/env bash
# Behavioral tests for brain's hooks end to end (capture.sh on UserPromptSubmit, load.sh,
# guard.sh; none ever fails a session), then the Node suite.
# shellcheck source=tests/lib.sh
# shellcheck disable=SC1090,SC1091
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
HOOK="capture.sh"

# brain needs Node with node:sqlite; a missing one fails the suite rather than skipping it.
command -v node >/dev/null 2>&1 || die "node is required to run the brain tests"
node --disable-warning=ExperimentalWarning -e 'require("node:sqlite")' 2>/dev/null \
  || die "node 22.13 or later (node:sqlite) is required to run the brain tests"

# These tests may run inside a cloud session; the hook must not see its marker.
unset CLAUDE_CODE_REMOTE
CLAUDE_BRAIN_DIR="$(new_tmpdir)/brain"
export CLAUDE_BRAIN_DIR
db="$CLAUDE_BRAIN_DIR/brain.db"

# count <sql> -> the first column of the first row
count() {
  node --disable-warning=ExperimentalWarning -e '
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.argv[1], { readOnly: true });
    console.log(Object.values(db.prepare(process.argv[2]).get())[0]);' "$db" "$1"
}

# assert_count <label> <sql> <expected>
assert_count() {
  local got
  got="$(count "$2" 2>&1)"
  if [ "$got" = "$3" ]; then _pass; else _fail "$1: '$2' gave '$got', expected '$3'"; fi
}

# A stated rule asks for a reflection; plain pushback is recorded as a session only.
assert_allow "pushback" "$HOOK" '{"session_id":"s1","hook_event_name":"UserPromptSubmit","cwd":"/w/acme","prompt":"no, not that file"}'
if [ -z "$_stdout" ]; then _pass; else _fail "pushback asked for a reflection: $_stdout"; fi
assert_count "session row" "SELECT cwd FROM sessions WHERE sid = 's1'" "/w/acme"
assert_allow "a stated rule" "$HOOK" '{"session_id":"s1","hook_event_name":"UserPromptSubmit","cwd":"/w/acme","prompt":"always use pnpm in this repo"}'
if jq -e '.hookSpecificOutput | .hookEventName == "UserPromptSubmit" and (.additionalContext | test("brain:reflect"))' >/dev/null 2>&1 <<<"$_stdout"; then
  _pass
else
  _fail "a stated rule: expected additionalContext, got: ${_stdout:-nothing}"
fi
assert_count "no column holds a prompt" "SELECT count(*) FROM pragma_table_info('events') WHERE name IN ('text', 'prompt')" "0"

# Learning off: the session is recorded, and nothing is asked.
config="$(dirname "${BASH_SOURCE[0]}")/../plugin/lib/config.mjs"
node "$config" learn off >/dev/null
assert_allow "learning off" "$HOOK" '{"session_id":"s2","hook_event_name":"UserPromptSubmit","cwd":"/w/acme","prompt":"always use pnpm"}'
if [ -z "$_stdout" ]; then _pass; else _fail "learning off asked for a reflection: $_stdout"; fi
node "$config" learn on >/dev/null

# A cloud container is thrown away: nothing is recorded there.
before="$(count "SELECT count(*) FROM sessions")"
CLAUDE_CODE_REMOTE=true assert_allow "cloud session" "$HOOK" '{"session_id":"c1","hook_event_name":"UserPromptSubmit","prompt":"always x"}'
assert_count "nothing recorded in the cloud" "SELECT count(*) FROM sessions" "$before"

# Never fails the session: bad input, no session id, an unwritable directory, no Node.
assert_allow "invalid JSON" "$HOOK" 'not json'
assert_allow "no session id" "$HOOK" '{"hook_event_name":"UserPromptSubmit","prompt":"always"}'
assert_count "nothing recorded for bad input" "SELECT count(*) FROM sessions" "$before"

blocker="$(new_tmpdir)/file"
: > "$blocker"
CLAUDE_BRAIN_DIR="$blocker/brain" assert_allow "unwritable brain dir" "$HOOK" \
  '{"session_id":"s3","hook_event_name":"UserPromptSubmit","prompt":"always"}'

# Run outside run_hook: the harness itself needs the PATH this case takes away.
nonode="$(new_tmpdir)"
ln -s "$(command -v dirname)" "$nonode/dirname"
for hook in capture.sh load.sh guard.sh; do
  status=0
  printf '%s' '{"session_id":"s3","hook_event_name":"UserPromptSubmit"}' | PATH="$nonode" "$BASH" "$HOOKS_DIR/$hook" || status=$?
  if [ "$status" -eq 0 ]; then _pass; else _fail "$hook with no node on PATH: expected exit 0, got $status"; fi
done

# The records are private to the user.
mode() { stat -c '%a' "$1" 2>/dev/null || stat -f '%Lp' "$1"; }
if [ "$(mode "$db")" = "600" ]; then _pass; else _fail "brain.db mode is $(mode "$db"), expected 600"; fi
if [ "$(mode "$CLAUDE_BRAIN_DIR")" = "700" ]; then _pass; else _fail "brain dir mode is $(mode "$CLAUDE_BRAIN_DIR"), expected 700"; fi

# The wiring: four hooks, all in the foreground with a timeout. UserPromptSubmit adds its ask to
# the prompt, SessionStart and SubagentStart load the lessons, PreToolUse guards the vault.
wiring="$(dirname "${BASH_SOURCE[0]}")/../plugin/hooks/hooks.json"
want='{"PreToolUse":"guard.sh","SessionStart":"load.sh","SubagentStart":"load.sh","UserPromptSubmit":"capture.sh"}'
if jq -e --argjson w "$want" '[.hooks | to_entries[] | {(.key): (.value | map(.hooks[] | select((.async != true) and (.timeout | type == "number")) | .command | split("/") | last) | join(","))}] | add == $w' "$wiring" >/dev/null; then
  _pass
else
  _fail "hooks.json must wire exactly $want, each in the foreground with a timeout"
fi
if jq -e '.hooks.PreToolUse[0].matcher == "Edit|Write|MultiEdit|NotebookEdit"' "$wiring" >/dev/null; then
  _pass
else
  _fail "PreToolUse must run guard.sh on Edit, Write, MultiEdit and NotebookEdit"
fi
CLAUDE_CODE_REMOTE=true assert_allow "load in the cloud" "load.sh" '{"session_id":"s9","hook_event_name":"SessionStart","cwd":"/w/acme"}'
if [ -z "$_stdout" ]; then _pass; else _fail "load.sh printed in a cloud session: $_stdout"; fi

# The guard refuses through JSON with exit 0, in the cloud too, where scheduled researchers
# write a vault. The cases live in vault.test.mjs.
vault="$(new_tmpdir)"
mkdir -p "$vault/.brain" "$vault/raw"
echo '{"mode":"local"}' >"$vault/.brain/vault.json"
echo 'source' >"$vault/raw/a.md"
CLAUDE_CODE_REMOTE=true assert_allow "guard in the cloud" "guard.sh" "{\"cwd\":\"$vault\",\"tool_name\":\"Edit\",\"tool_input\":{\"file_path\":\"raw/a.md\"}}"
if jq -e '.hookSpecificOutput.permissionDecision == "deny"' >/dev/null 2>&1 <<<"$_stdout"; then _pass; else _fail "guard.sh did not refuse an edit in raw/: $_stdout"; fi
assert_allow "guard outside raw" "guard.sh" "{\"cwd\":\"$vault\",\"tool_name\":\"Write\",\"tool_input\":{\"file_path\":\"wiki/a.md\"}}"
if [ -z "$_stdout" ]; then _pass; else _fail "guard.sh printed for a wiki page: $_stdout"; fi

if node --test "$(dirname "${BASH_SOURCE[0]}")"/*.test.mjs >"$FIXTURE_ROOT/node-test.log" 2>&1; then
  _pass
else
  cat "$FIXTURE_ROOT/node-test.log" >&2
  _fail "node --test suite failed"
fi

finish
