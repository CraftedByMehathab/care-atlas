"""Resolve the server-side settings shared by Atlas, Cloud tools and deployment.

ADK or the operator CLI loads the local agent `.env` without overriding variables
already in the environment. Agent Runtime supplies its environment at startup.
"""

import os
import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Hold the resolved Google Cloud target and storage mode for one deployment."""
    project_id: str
    gemini_location: str
    gemini_model: str
    dataset_id: str
    bigquery_location: str = "US"
    artifact_bucket: str = ""
    firestore_database: str = ""
    local_directory: str = ".careatlas"
    explain_model_id: str = ""

    @classmethod
    def from_env(cls) -> "Settings":
        """Read validated settings and apply the documented local defaults.

        Returns:
            Immutable application configuration.

        Raises:
            ValueError: A required ID is invalid or only one cloud storage setting is provided.
        """
        project_id = os.environ.get("GOOGLE_CLOUD_PROJECT", "")
        if not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project_id):
            raise ValueError("Set GOOGLE_CLOUD_PROJECT to a valid Google Cloud project ID.")

        dataset_id = os.environ.get("A4I_DATASET", "a4i_telehealth")
        if not re.fullmatch(r"[A-Za-z0-9_]{1,1024}", dataset_id):
            raise ValueError("Set A4I_DATASET to a valid BigQuery dataset ID.")
        model = os.environ.get("CAREATLAS_EXPLAIN_MODEL", "")
        if model and not re.fullmatch(r"[A-Za-z0-9_]{1,1024}", model):
            raise ValueError("Set CAREATLAS_EXPLAIN_MODEL to a BigQuery model ID in A4I_DATASET.")
        bucket = os.environ.get("CAREATLAS_ARTIFACT_BUCKET", "")
        database = os.environ.get("CAREATLAS_FIRESTORE_DATABASE", "")
        if bool(bucket) != bool(database):
            raise ValueError("Set both CAREATLAS_ARTIFACT_BUCKET and CAREATLAS_FIRESTORE_DATABASE.")

        return cls(
            project_id=project_id,
            gemini_location=os.environ.get("GOOGLE_CLOUD_LOCATION", "global"),
            gemini_model=os.environ.get("CAREATLAS_GEMINI_MODEL", "gemini-4-hydrogen"),
            dataset_id=dataset_id,
            bigquery_location=os.environ.get("A4I_LOCATION", "US"),
            artifact_bucket=bucket,
            firestore_database=database,
            local_directory=os.environ.get("CAREATLAS_LOCAL_DIRECTORY", ".careatlas"),
            explain_model_id=model,
        )
