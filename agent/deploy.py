"""Validate or deploy the shared CareAtlas ADK app to Google Agent Runtime."""

import argparse
import os
import shutil
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

import cloudpickle
import vertexai
from dotenv import load_dotenv
from vertexai import agent_engines, types

_ROOT = Path(__file__).resolve().parent


def main() -> None:
    """Validate an ADK bundle or package it for an explicitly requested deploy."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--region", default="us-central1", help="Agent Runtime deployment region")
    parser.add_argument("--service-account", help="Existing dedicated runtime service account email")
    parser.add_argument("--resource", help="Existing Agent Runtime resource name to update")
    parser.add_argument("--apply", action="store_true", help="Apply the approved deployment")
    args = parser.parse_args()
    load_dotenv(_ROOT / "care_atlas" / ".env")

    from care_atlas.agent import root_agent
    from care_atlas.config import Settings

    settings = Settings.from_env()
    vertexai.init(project=settings.project_id, location=args.region)
    # The legacy enable_tracing flag also captures message content in ADK spans.
    # Use the managed metadata telemetry setting on the deployment instead.
    app = agent_engines.AdkApp(agent=root_agent, app_name="care_atlas")
    if not args.apply:
        cloudpickle.loads(cloudpickle.dumps(app))
        print(f"Validated serialization for CareAtlas in {settings.project_id}/{args.region}.")
        return
    if not args.service_account or not settings.artifact_bucket or not settings.firestore_database:
        parser.error("Deployment requires an existing runtime service account, bucket and Firestore database.")
    # The SDK accepts requirement specifiers, so keep file comments out of the API payload.
    requirements = [line for line in (_ROOT / "requirements-runtime.txt").read_text().splitlines()
                    if line.strip() and not line.lstrip().startswith("#")]
    config = {
        "display_name": "careatlas-dev",
        "staging_bucket": f"gs://{settings.artifact_bucket}",
        "gcs_dir_name": "deployment/careatlas-dev",
        "requirements": [*requirements,
                         "google-cloud-aiplatform[agent_engines,adk]==1.165.1",
                         f"cloudpickle=={version('cloudpickle')}", f"pydantic=={version('pydantic')}"],
        "service_account": args.service_account,
        "identity_type": types.IdentityType.SERVICE_ACCOUNT,
        # The development demo can cold start and needs at most one replica.
        "min_instances": 0,
        "max_instances": 1,
        "env_vars": {
            # Agent Runtime owns the GOOGLE_CLOUD_PROJECT and LOCATION settings.
            # The serialized Gemini configuration retains its inference location.
            "CAREATLAS_GEMINI_MODEL": settings.gemini_model,
            "A4I_DATASET": settings.dataset_id,
            "A4I_LOCATION": settings.bigquery_location,
            "CAREATLAS_ARTIFACT_BUCKET": settings.artifact_bucket,
            "CAREATLAS_FIRESTORE_DATABASE": settings.firestore_database,
            "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
        },
    }
    if settings.explain_model_id:
        config["env_vars"]["CAREATLAS_EXPLAIN_MODEL"] = settings.explain_model_id
    client = vertexai.Client(project=settings.project_id, location=args.region, http_options={"api_version": "v1beta1"})
    with TemporaryDirectory(prefix="careatlas-deploy-") as directory:
        package = Path(directory) / "care_atlas"
        shutil.copytree(_ROOT / "care_atlas", package, ignore=shutil.ignore_patterns(".env*", "__pycache__", "*.pyc"))
        # The SDK uses the supplied path as the archive member name. Keep the
        # package at the archive root so the managed process can import it.
        previous_directory = Path.cwd()
        try:
            os.chdir(directory)
            config["extra_packages"] = ["care_atlas"]
            if args.resource:
                remote = client.agent_engines.update(name=args.resource, agent=app, config=config)
            else:
                existing = [agent.api_resource.name for agent in client.agent_engines.list()
                            if agent.api_resource.display_name == config["display_name"]]
                if existing:
                    parser.error(f"A deployment already exists. Pass --resource {existing[0]} to update it.")
                remote = client.agent_engines.create(agent=app, config=config)
        finally:
            os.chdir(previous_directory)
    print(remote.api_resource.name)


if __name__ == "__main__":
    main()
