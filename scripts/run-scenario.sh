#!/usr/bin/env bash
# Run a named Markdown scenario against the deployed CareAtlas backend.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/.." && pwd)"
python="${CAREATLAS_PYTHON:-$repo_root/agent/.venv/bin/python}"
if [[ ! -x "$python" && -z "${CAREATLAS_PYTHON:-}" ]]; then
  python=python3
fi

export PYTHONPATH="$repo_root/agent${PYTHONPATH:+:$PYTHONPATH}"
exec "$python" -u "$script_dir/run_scenario.py" "$@"
