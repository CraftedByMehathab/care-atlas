"""Replay Markdown prompts against Atlas and save a transcript and verified exports.

The shell entry point locates the project's Python environment. This driver
uses the same managed Agent Runtime session and artifact APIs as the backend
smoke test. Markdown is data. The one operator step has its own explicit flag.
"""

import argparse
import asyncio
import json
import os
import re
import sys
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from tempfile import mkdtemp

_ROOT = Path(__file__).resolve().parents[1]
_SCENARIOS = _ROOT / "scripts" / "scenarios"
_SAFE_NAME = r"[a-z][a-z0-9_-]*"
_URI = re.compile(r"careatlas://artifact/[a-f0-9]{64}")
_APPROVAL = "{{approval_uri}}"


@dataclass(frozen=True)
class Step:
    """Describe one prompt or the explicitly enabled demo approval operation."""

    prompt: str = ""
    expected_kinds: tuple[str, ...] = ()
    approve: bool = False


def _read_scenario(path: Path) -> list[Step]:
    """Parse ordered prompt headings and verify the placement of approval tokens."""
    sections = re.split(r"^## (.+)$", path.read_text(encoding="utf-8"), flags=re.MULTILINE)[1:]
    steps = []
    expected_kinds = set()
    for heading, body in zip(sections[::2], sections[1::2]):
        if heading == "Approve demo proposal":
            if "proposal" not in expected_kinds or any(step.approve for step in steps):
                raise ValueError("Demo approval must appear once, after a prompt that expects a proposal artifact.")
            steps.append(Step(approve=True))
            continue
        match = re.fullmatch(r"Prompt(?: \(([^()]+)\))?", heading)
        if not match or not body.strip():
            raise ValueError(f"Invalid scenario heading or empty prompt in {path.name}: {heading}")
        if _APPROVAL in body and not any(step.approve for step in steps):
            raise ValueError("An approval URI can only be used after the explicit demo approval step.")
        kinds = tuple(part.strip() for part in match[1].split(",")) if match[1] else ()
        if any(not re.fullmatch(_SAFE_NAME, kind) for kind in kinds):
            raise ValueError(f"Invalid expected artifact kind in {path.name}: {heading}")
        expected_kinds.update(kinds)
        steps.append(Step(prompt=body.strip(), expected_kinds=kinds))
    if not steps:
        raise ValueError("A scenario needs at least one ## Prompt section.")
    return steps


async def _turn(remote, user: str, session: str, prompt: str, deadline: int) -> tuple[str, list[str]]:
    """Read Agent Runtime events, displaying tool starts and collecting safe output."""
    answers = []
    partials = []
    uris = {}
    async with asyncio.timeout(deadline):
        async for event in remote.async_stream_query(user_id=user, session_id=session, message=prompt):
            error = event.get("error_message") or event.get("errorMessage")
            if error:
                raise RuntimeError(error)
            actions = event.get("actions") or {}
            state = actions.get("state_delta") or actions.get("stateDelta") or {}
            for value in state.values():
                if isinstance(value, str) and _URI.fullmatch(value):
                    uris[value] = None
            for part in (event.get("content") or {}).get("parts", []):
                call = part.get("function_call") or part.get("functionCall")
                if call and call.get("name"):
                    print(f"  → {call['name']}", flush=True)
                response = part.get("function_response") or part.get("functionResponse")
                if response:
                    uris.update(dict.fromkeys(_URI.findall(json.dumps(response.get("response", {})))))
                text = part.get("text")
                if text and not part.get("thought") and event.get("author") == "atlas":
                    (partials if event.get("partial") else answers).append(text)
    answer = "\n".join(answers).strip() or "".join(partials).strip()
    if not answer:
        raise RuntimeError("Atlas returned no user-facing answer.")
    uris.update(dict.fromkeys(_URI.findall(answer)))
    return answer, list(uris)


def _download(store, scope: str, uris: list[str], output: Path, manifest: dict) -> list[dict]:
    """Write verified artifacts once and return the entries first seen on this turn."""
    downloaded = []
    known = {artifact["uri"] for artifact in manifest["artifacts"]}
    for uri in uris:
        if uri in known:
            continue
        try:
            entry, data = store.get(scope, uri)
        except FileNotFoundError:
            print(f"  ! Unavailable artifact reference {uri}", file=sys.stderr)
            continue
        kind, extension = entry["kind"], entry["extension"]
        if not re.fullmatch(_SAFE_NAME, kind) or extension not in {"json", "pdf", "csv"}:
            raise ValueError("An artifact manifest has an unsupported filename.")
        relative = f"artifacts/{kind}-{uri.rsplit('/', 1)[1]}.{extension}"
        (output / relative).write_bytes(data)
        record = {**entry, "path": relative}
        manifest["artifacts"].append(record)
        downloaded.append(record)
        print(f"  ← {relative}")
    return downloaded


async def _run(name: str, steps: list[Step], env_file: Path | None) -> None:
    import vertexai
    from dotenv import load_dotenv

    from care_atlas.artifacts import ArtifactStore, session_scope
    from care_atlas.config import Settings
    from care_atlas.operator import approve_proposal

    env_path = env_file or _ROOT / ".env"
    if env_file and not env_path.is_file():
        raise ValueError(f"Environment file does not exist: {env_path}")
    load_dotenv(env_path, override=False)
    settings = Settings.from_env()
    resource = os.environ.get("CAREATLAS_RUNTIME_RESOURCE", "")
    endpoint = re.fullmatch(r"projects/([a-z0-9-]+)/locations/([a-z0-9-]+)/reasoningEngines/([0-9]+)", resource)
    if not endpoint or not settings.artifact_bucket or not settings.firestore_database:
        raise ValueError("Set CAREATLAS_RUNTIME_RESOURCE, CAREATLAS_ARTIFACT_BUCKET and CAREATLAS_FIRESTORE_DATABASE in .env.")

    deadline = int(os.environ.get("CAREATLAS_SCENARIO_TIMEOUT_SEC", "240"))
    if deadline <= 0:
        raise ValueError("CAREATLAS_SCENARIO_TIMEOUT_SEC must be a positive number of seconds.")
    output_root = Path(os.environ.get("CAREATLAS_SCENARIO_OUTPUT_DIR") or _ROOT / ".careatlas" / "scenarios").expanduser()
    output_root.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    output = Path(mkdtemp(prefix=f"{name}-{stamp}-", dir=output_root)).resolve()
    (output / "artifacts").mkdir()
    print(f"Opening managed session for {name}\nRuntime {resource}\nOutput {output}")
    user = "careatlas-scenario-" + uuid.uuid4().hex[:12]
    manifest = {"scenario": name, "runtime_resource": resource, "user_id": user, "session_id": None,
                "status": "running", "completed_steps": 0, "artifacts": []}
    approval_uri = ""

    try:
        client = vertexai.Client(project=settings.project_id, location=endpoint[2], http_options={"api_version": "v1beta1"})
        remote = client.agent_engines.get(name=resource)
        session = (await remote.async_create_session(user_id=user))["id"]
        manifest["session_id"] = session
        scope = session_scope(user, session)
        store = ArtifactStore(settings)
        print(f"Session {session}")
        with (output / "transcript.md").open("w", encoding="utf-8") as transcript:
            transcript.write(f"# {name}\n\nSession `{session}`\n")
            for index, step in enumerate(steps, 1):
                if step.approve:
                    proposal = next(item for item in reversed(manifest["artifacts"]) if item["kind"] == "proposal")
                    print(f"\n[{index}/{len(steps)}] Explicitly approving this demo proposal.")
                    approval_uri = (await asyncio.to_thread(approve_proposal, store, scope, proposal["uri"]))["uri"]
                    await asyncio.to_thread(_download, store, scope, [approval_uri], output, manifest)
                    transcript.write(f"\n## Step {index} — Demo approval\n\n`{approval_uri}`\n")
                else:
                    prompt = step.prompt.replace(_APPROVAL, approval_uri)
                    print(f"\n[{index}/{len(steps)}] Sending prompt\n{prompt}")
                    transcript.write(f"\n## Step {index} — Planner\n\n{prompt}\n")
                    transcript.flush()
                    answer, uris = await _turn(remote, user, session, prompt, deadline)
                    print(f"\nAtlas\n{answer}\n")
                    transcript.write(f"\n### Atlas\n\n{answer}\n")
                    new = await asyncio.to_thread(_download, store, scope, uris, output, manifest)
                    missing = set(step.expected_kinds) - {entry["kind"] for entry in new}
                    if missing:
                        raise RuntimeError(f"Step {index} did not produce the expected artifacts: {', '.join(sorted(missing))}.")
                manifest["completed_steps"] = index
        manifest["status"] = "completed"
    finally:
        if manifest["status"] == "running":
            manifest["status"] = "failed"
        (output / "run.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"\nRun {manifest['status']}. See {output / 'run.json'}")


def main() -> int:
    """Validate a named scenario, show its prompts or run it against the backend."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenario", nargs="?")
    parser.add_argument("--list", action="store_true", help="List the Markdown scenario names")
    parser.add_argument("--dry-run", action="store_true", help="Show validated prompts without cloud requests")
    parser.add_argument("--env-file", type=Path, help="Load settings from this file instead of the root .env")
    parser.add_argument("--approve-demo", action="store_true", help="Allow the scenario's explicit demo proposal approval")
    args = parser.parse_args()
    if args.list:
        for path in sorted(_SCENARIOS.glob("*.md")):
            print(path.stem)
        return 0
    if not args.scenario or not re.fullmatch(_SAFE_NAME, args.scenario):
        parser.error("Provide a scenario name from --list.")
    try:
        steps = _read_scenario(_SCENARIOS / f"{args.scenario}.md")
        if any(step.approve for step in steps) and not args.approve_demo:
            parser.error("This scenario approves a simulated proposal. Pass --approve-demo to authorize that step.")
        if args.dry_run:
            for step in steps:
                print("[Explicit demo proposal approval]" if step.approve else step.prompt)
        else:
            asyncio.run(_run(args.scenario, steps, args.env_file))
    except ModuleNotFoundError as error:
        print(f"Missing dependency {error.name}. Install agent/requirements-dev.txt as shown in scripts/README.md.", file=sys.stderr)
        return 1
    except TimeoutError:
        print("A backend turn timed out. See the transcript and run.json for the completed steps.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("Scenario interrupted.", file=sys.stderr)
        return 130
    except Exception as error:
        print(f"Scenario failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
