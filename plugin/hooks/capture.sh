#!/usr/bin/env bash
# UserPromptSubmit: hands the payload to capture.mjs, which records the session and may ask
# Claude to consider a lesson. Always exits 0: a missing Node must not disturb the session. A
# cloud container is thrown away with its records, so brain records nothing there (#3).
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && exit 0
command -v node >/dev/null 2>&1 || exit 0
node --disable-warning=ExperimentalWarning "$(dirname "${BASH_SOURCE[0]}")/../lib/capture.mjs" || true
exit 0
