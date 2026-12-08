"""Check named prompt validation and explicit approval at the shell entry points."""

import os
import subprocess
import sys
from pathlib import Path


_ROOT = Path(__file__).resolve().parents[2]


def _run(script: str, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["bash", str(_ROOT / "scripts" / script), *args],
        env={**os.environ, "CAREATLAS_PYTHON": sys.executable},
        cwd=_ROOT / "agent", capture_output=True, text=True, check=False, timeout=10,
    )


def test_lists_scenarios_and_preserves_turn_order():
    """List all checked-in prompts and preview the budget edit without credentials."""
    listing = _run("run-scenario.sh", "--list")
    assert listing.returncode == 0
    assert set(listing.stdout.splitlines()) == {"discovery", "budget-revision", "proposal", "evaluation"}
    replay = _run("run-scenario.sh", "budget-revision", "--dry-run")
    assert replay.returncode == 0
    assert replay.stdout.index("$2 million") < replay.stdout.index("$1.4 million")


def test_demo_approval_requires_an_explicit_flag():
    """Reject the approval scenario before opening a hosted session without consent."""
    rejected = _run("run-scenario.sh", "evaluation", "--dry-run")
    assert rejected.returncode == 2 and "--approve-demo" in rejected.stderr
    accepted = _run("run-scenario.sh", "evaluation", "--dry-run", "--approve-demo")
    assert accepted.returncode == 0
    assert accepted.stdout.index("[Explicit demo proposal approval]") < accepted.stdout.index("{{approval_uri}}")


def test_batch_validates_all_names_before_starting_a_scenario():
    """An invalid name later in a batch prevents an earlier hosted request."""
    result = _run("run-scenarios.sh", "discovery", "../proposal")
    assert result.returncode == 2
    assert result.stdout == ""
    assert "scenario name" in result.stderr
