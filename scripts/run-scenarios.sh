#!/usr/bin/env bash
# Run scenarios sequentially in independent managed sessions.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ "${1:-}" == --help ]]; then
  printf 'Usage: bash scripts/run-scenarios.sh [--approve-demo] SCENARIO [SCENARIO ...]\n'
  exit 0
fi

approve_demo=false
if [[ "${1:-}" == --approve-demo ]]; then
  approve_demo=true
  shift
fi
if [[ "$#" -eq 0 ]]; then
  printf 'Provide scenario names. Run bash scripts/run-scenario.sh --list to see them.\n' >&2
  exit 2
fi

# Validate all names and explicit approval requirements before the first hosted call.
for scenario in "$@"; do
  if "$approve_demo"; then
    bash "$script_dir/run-scenario.sh" --dry-run --approve-demo -- "$scenario" >/dev/null
  else
    bash "$script_dir/run-scenario.sh" --dry-run -- "$scenario" >/dev/null
  fi
done

for scenario in "$@"; do
  printf '\n== %s ==\n' "$scenario"
  if "$approve_demo"; then
    bash "$script_dir/run-scenario.sh" --approve-demo -- "$scenario"
  else
    bash "$script_dir/run-scenario.sh" -- "$scenario"
  fi
done
