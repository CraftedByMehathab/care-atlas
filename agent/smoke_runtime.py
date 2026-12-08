"""Verify the deployed Atlas stream, retained session and private report artifacts."""

import argparse
import asyncio
import re
import uuid
from pathlib import Path

import vertexai
from dotenv import load_dotenv

from care_atlas.artifacts import ArtifactStore, session_scope
from care_atlas.config import Settings

_ARTIFACT_URI = re.compile(r"careatlas://artifact/[a-f0-9]{64}")


async def _ask(remote, user: str, session: str, message: str) -> str:
    parts = []
    async with asyncio.timeout(150):
        async for event in remote.async_stream_query(user_id=user, session_id=session, message=message):
            if event.get("author") == "atlas":
                parts.extend(part.get("text", "") for part in (event.get("content") or {}).get("parts", [])
                             if not part.get("thought"))
    return "\n".join(parts)


def _find(store: ArtifactStore, scope: str, answer: str, kind: str) -> tuple[dict, bytes]:
    for uri in dict.fromkeys(_ARTIFACT_URI.findall(answer)):
        manifest, data = store.get(scope, uri)
        if manifest["kind"] == kind:
            return manifest, data
    raise AssertionError(f"Atlas did not return a readable {kind} artifact: {answer[:1000]}")


async def main() -> None:
    """Create a hosted session and verify two turns against its persisted artifacts."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("resource", help="Full Agent Runtime resource name")
    parser.add_argument("--region", default="us-central1")
    args = parser.parse_args()
    load_dotenv(Path(__file__).parent / "care_atlas" / ".env")
    settings = Settings.from_env()
    if not settings.artifact_bucket or not settings.firestore_database:
        parser.error("Set the deployed bucket and database before running the hosted smoke test.")
    client = vertexai.Client(project=settings.project_id, location=args.region,
                             http_options={"api_version": "v1beta1"})
    remote = client.agent_engines.get(name=args.resource)
    user = "careatlas-smoke-" + uuid.uuid4().hex[:8]
    session = await remote.async_create_session(user_id=user)
    session_id = session["id"]
    scope = session_scope(user, session_id)
    store = ArtifactStore(settings)
    first = await _ask(remote, user, session_id, "Look up the observed routine checkup rate in Mississippi tract "
                     "28011950100. Include the year, source and Discovery artifact URI.")
    discovery, _ = _find(store, scope, first, "discovery")
    facts = store.get_json(scope, discovery["uri"], "discovery")
    assert facts["rows"][0]["routine_checkup_pct"] == 85.7
    assert facts["managed_mcp_observation"]["status"] == "ok"
    print(f"Hosted Discovery verified for session {session_id} and user {user}.", flush=True)

    second = await _ask(remote, user, session_id, "Using the same tract evidence from the previous turn, "
                        "apply a $1.4 million Track 2 budget, then draft a PDF report and CSV. Include their URIs.")
    proposal, _ = _find(store, scope, second, "proposal")
    draft = store.get_json(scope, proposal["uri"], "proposal")
    run = store.get_json(scope, draft["allocation_uri"], "allocation")
    assert run["budget_cents"] == 140_000_000
    assert run["proposed_cents"] + run["remaining_cents"] == run["budget_cents"]
    assert draft["discovery_uri"] == discovery["uri"]
    assert store.get(scope, draft["pdf_uri"])[1].startswith(b"%PDF")
    assert discovery["uri"].encode() in store.get(scope, draft["csv_uri"])[1]
    print("Hosted session reuse, allocation and private PDF/CSV artifacts verified.", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
