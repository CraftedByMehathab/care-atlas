"""Explicit approval and authorized export access for a trusted backend operator."""

import argparse
import json
from pathlib import Path

from dotenv import load_dotenv

from .artifacts import ArtifactStore, session_scope
from .config import Settings


def approve_proposal(store: ArtifactStore, scope: str, proposal_uri: str) -> dict:
    """Freeze a saved draft and the demo adoption target outside the model toolset.

    Args:
        store: Artifact store configured for the trusted operator.
        scope: The planner session namespace the operator is authorized to access.
        proposal_uri: Exact draft proposal artifact URI to approve.

    Returns:
        The immutable approval manifest, safe to give to Evaluation.

    Raises:
        FileNotFoundError: The draft is unavailable in the authorized session.
        ValueError: The URI does not identify an eligible proposal draft.
    """
    proposal = store.get_json(scope, proposal_uri, "proposal")
    return store.save_json(scope, "approval", {
        "proposal_uri": proposal_uri, "allocation_uri": proposal["allocation_uri"],
        "adoption_target_share": 0.8, "adoption_baseline_share": None, "target_version": "demo-v1",
    })


def main() -> None:
    """Run a trusted operator's explicit approval or exclusive file download."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--user", required=True, help="Authorized ADK user ID")
    parser.add_argument("--session", required=True, help="Authorized ADK session ID")
    commands = parser.add_subparsers(dest="operation", required=True)
    approve = commands.add_parser("approve", help="Explicitly approve the given immutable draft")
    approve.add_argument("uri")
    download = commands.add_parser("download", help="Read an artifact in the given session")
    download.add_argument("uri")
    download.add_argument("output", type=Path)
    args = parser.parse_args()
    load_dotenv(Path(__file__).with_name(".env"))
    store = ArtifactStore(Settings.from_env())
    scope = session_scope(args.user, args.session)
    if args.operation == "approve":
        print(json.dumps(approve_proposal(store, scope, args.uri)))
        return
    manifest, data = store.get(scope, args.uri)
    with args.output.open("xb") as output:
        output.write(data)
    print(json.dumps(manifest))


if __name__ == "__main__":
    main()
