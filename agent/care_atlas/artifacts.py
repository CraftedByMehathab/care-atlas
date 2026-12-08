"""Session-scoped artifact storage with immutable Cloud Storage writes."""

import hashlib
import json
import logging
import os
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

from google.api_core.exceptions import AlreadyExists, PreconditionFailed
from google.cloud import firestore, storage
from opentelemetry import trace

from .config import Settings

_LOGGER = logging.getLogger(__name__)
_TRACER = trace.get_tracer(__name__)
_URI = "careatlas://artifact/"
_FORMATS = {"json": "application/json", "pdf": "application/pdf", "csv": "text/csv"}
_MAX_BYTES = 4 * 1024 * 1024


def json_bytes(value: dict) -> bytes:
    """Encode a result consistently so unchanged contents produce the same checksum.

    Args:
        value: A JSON-compatible task result.

    Returns:
        UTF-8 encoded JSON with sorted keys.

    Raises:
        ValueError: The payload contains a non-finite number.
        TypeError: A payload value is not JSON serializable.
    """
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False).encode("utf-8")


def session_scope(user_id: str, session_id: str) -> str:
    """Derive an opaque storage namespace from trusted ADK session identity.

    Args:
        user_id: The authenticated ADK caller's user ID.
        session_id: The matching ADK conversation ID.

    Returns:
        A stable SHA-256 namespace. Authorization is checked by the trusted caller.
    """
    return hashlib.sha256(json.dumps([user_id, session_id]).encode()).hexdigest()


def _write_once(path: Path, data: bytes) -> None:
    """Publish complete bytes atomically, including across local processes."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent) as temporary:
        temporary.write(data)
        temporary.flush()
        try:
            os.link(temporary.name, path)
        except FileExistsError:
            if path.read_bytes() != data:
                raise ValueError("Artifact content conflicts with the existing file.")


class ArtifactStore:
    """Store bytes in Cloud Storage and manifests in Firestore, or on disk locally.

    A URI is valid only with its server-resolved session scope. Callers never
    supply bucket or object names. Content addressing gives identical writes
    the same ID. Reads check the recorded generation and SHA-256 checksum.

    The runtime requires create and read access to the bucket's `artifacts/`
    prefix and document access to the configured Firestore database. The operator
    must pass the scope of the authorized ADK user and session. The opaque URI
    alone gives no access to the data.
    """

    def __init__(self, settings: Settings):
        self.settings = settings

    @staticmethod
    def _validate_scope(scope: str) -> None:
        if not re.fullmatch(r"[a-f0-9]{64}", scope):
            raise ValueError("A valid session scope is required.")

    def _document(self, scope: str, artifact_id: str):
        db = firestore.Client(project=self.settings.project_id, database=self.settings.firestore_database)
        return db.document(f"careatlas_sessions/{scope}/artifacts/{artifact_id}")

    def _path(self, scope: str, artifact_id: str) -> Path:
        return Path(self.settings.local_directory) / "artifacts" / scope / artifact_id

    def save(self, scope: str, kind: str, data: bytes, extension: str = "json") -> dict:
        """Create a scoped export or evidence artifact. An identical retry is safe.

        Args:
            scope: Server-resolved session namespace.
            kind: Lowercase artifact kind used to separate notes and decisions.
            data: Validated payload bytes, up to 4 MiB.
            extension: One of `json`, `csv` or `pdf`.

        Returns:
            A manifest with the artifact URI, content type, length and checksum.
            Cloud manifests include the exact Cloud Storage generation.

        Raises:
            ValueError: The scope, format, size or existing content is invalid.
            GoogleAPICallError: A cloud write or manifest operation fails.
            OSError: The local artifact cannot be written.
        """
        self._validate_scope(scope)
        if not re.fullmatch(r"[a-z][a-z0-9_]{0,31}", kind) or extension not in _FORMATS:
            raise ValueError("Unsupported artifact kind or format.")
        if len(data) > _MAX_BYTES:
            raise ValueError("Artifacts must be at most 4 MiB.")
        checksum = hashlib.sha256(data).hexdigest()
        artifact_id = hashlib.sha256(f"{kind}:{extension}:{checksum}".encode()).hexdigest()
        manifest = {"uri": _URI + artifact_id, "kind": kind, "extension": extension, "size": len(data),
                    "content_type": _FORMATS[extension], "sha256": checksum}
        with _TRACER.start_as_current_span("artifact.save") as span:
            span.set_attribute("careatlas.artifact_id", artifact_id)
            if self.settings.artifact_bucket:
                self._save_cloud(scope, artifact_id, manifest, data)
            else:
                path = self._path(scope, artifact_id)
                _write_once(path / "body", data)
                _write_once(path / "manifest.json", json_bytes(manifest))
        _LOGGER.info("artifact_saved", extra={"artifact_id": artifact_id, "kind": kind})
        return manifest

    def _save_cloud(self, scope: str, artifact_id: str, manifest: dict, data: bytes) -> None:
        client = storage.Client(project=self.settings.project_id)
        blob = client.bucket(self.settings.artifact_bucket).blob(f"artifacts/{scope}/{artifact_id}")
        blob.metadata = {"sha256": manifest["sha256"]}
        try:
            blob.upload_from_string(data, content_type=manifest["content_type"], if_generation_match=0, timeout=20)
        except PreconditionFailed:
            blob.reload(timeout=10)
            if (blob.metadata or {}).get("sha256") != manifest["sha256"] or blob.size != len(data):
                raise ValueError("The existing Cloud Storage object does not match this artifact.")
        manifest["generation"] = str(blob.generation)
        document = self._document(scope, artifact_id)
        try:
            document.create(manifest, timeout=10)
        except AlreadyExists:
            if document.get(timeout=10).to_dict() != manifest:
                raise ValueError("The existing artifact manifest does not match this object.")

    def get(self, scope: str, uri: str) -> tuple[dict, bytes]:
        """Load a verified artifact by URI in the same session.

        Args:
            scope: Server-resolved session namespace.
            uri: Opaque CareAtlas artifact URI obtained from a prior task.

        Returns:
            The manifest and verified bytes for its exact object generation.

        Raises:
            FileNotFoundError: The scope has no manifest for the given URI.
            ValueError: The URI is invalid or the stored content fails verification.
            GoogleAPICallError: Cloud Storage or Firestore could not complete the read.
        """
        self._validate_scope(scope)
        if not uri.startswith(_URI) or not re.fullmatch(r"[a-f0-9]{64}", uri[len(_URI):]):
            raise ValueError("Pass a CareAtlas artifact URI.")
        artifact_id = uri[len(_URI):]
        with _TRACER.start_as_current_span("artifact.get") as span:
            span.set_attribute("careatlas.artifact_id", artifact_id)
            if self.settings.artifact_bucket:
                manifest = self._document(scope, artifact_id).get(timeout=10).to_dict()
                if manifest is None:
                    raise FileNotFoundError("The artifact is unavailable in this session.")
                generation = int(manifest["generation"])
                client = storage.Client(project=self.settings.project_id)
                blob = client.bucket(self.settings.artifact_bucket).blob(
                    f"artifacts/{scope}/{artifact_id}", generation=generation)
                data = blob.download_as_bytes(if_generation_match=generation, timeout=15)
            else:
                path = self._path(scope, artifact_id)
                manifest = json.loads((path / "manifest.json").read_bytes())
                data = (path / "body").read_bytes()
            if len(data) != manifest["size"] or hashlib.sha256(data).hexdigest() != manifest["sha256"]:
                raise ValueError("Stored artifact failed integrity validation.")
        return manifest, data

    def save_json(self, scope: str, kind: str, value: dict) -> dict:
        """Save a structured task result through the same immutable write path.

        Args:
            scope: Server-resolved session namespace.
            kind: Expected artifact kind.
            value: JSON-compatible task output.

        Returns:
            The session-scoped artifact manifest.
        """
        return self.save(scope, kind, json_bytes(value))

    def get_json(self, scope: str, uri: str, kind: str) -> dict:
        """Load a structured result and verify its expected role in the pipeline.

        Args:
            scope: Server-resolved session namespace.
            uri: Artifact URI obtained from a prior task.
            kind: Artifact kind required by this operation.

        Returns:
            The verified JSON document.

        Raises:
            ValueError: The manifest's kind or format does not match the operation.
        """
        manifest, content = self.get(scope, uri)
        if manifest["kind"] != kind or manifest["extension"] != "json":
            raise ValueError(f"This operation requires a {kind} artifact URI.")
        return json.loads(content)
