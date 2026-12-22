#!/usr/bin/env bash
# PreToolUse in the foreground: keeps a vault's raw/ and wiki/lessons/ as brain left them
# (lib/guard.mjs). Runs in cloud sessions too, where scheduled researchers write the vault.
# Always exits 0: a refusal is JSON on stdout, and a missing node allows the call.
command -v node >/dev/null 2>&1 || exit 0
node --disable-warning=ExperimentalWarning "$(dirname "${BASH_SOURCE[0]}")/../lib/guard.mjs" || true
exit 0
