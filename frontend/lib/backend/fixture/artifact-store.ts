/**
 * Local artifact store for the fixture backend, laid out like the agent's
 * `ArtifactStore` in local mode: `<dir>/<scope>/<artifact id>/{body,manifest.json}`.
 * Same scope hash and content-addressed IDs, so a URI is useless outside its session.
 * CAREATLAS_FIXTURE_DIR sets the directory (default `.careatlas/fixture-artifacts`).
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "@/lib/api-error";
import type { SessionRef } from "@/lib/backend/types";

const URI_PREFIX = "careatlas://artifact/";
const CONTENT_TYPES = {
  json: "application/json",
  csv: "text/csv",
  pdf: "application/pdf",
} as const;
type Extension = keyof typeof CONTENT_TYPES;

interface Manifest {
  uri: string;
  kind: string;
  extension: Extension;
  content_type: string;
  size: number;
  sha256: string;
}

// A runtime directory, not a bundle input: keep Turbopack from tracing it.
const root = () =>
  path.resolve(
    /*turbopackIgnore: true*/ process.env.CAREATLAS_FIXTURE_DIR ??
      ".careatlas/fixture-artifacts",
  );

const sha256 = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");

/** Same as `artifacts.session_scope`: SHA-256 of Python's `json.dumps([user, session])`. */
export function sessionScope({ userId, sessionId }: SessionRef) {
  return sha256(`[${JSON.stringify(userId)}, ${JSON.stringify(sessionId)}]`);
}

/** JSON with sorted keys, like `artifacts.json_bytes`, so identical results share an ID. */
function sortedJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(sortedJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${sortedJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function artifactDir(ref: SessionRef, uri: string) {
  const id = uri.startsWith(URI_PREFIX) ? uri.slice(URI_PREFIX.length) : "";
  if (!/^[a-f0-9]{64}$/.test(id)) throw notFound("The artifact");
  return path.join(root(), sessionScope(ref), id);
}

export async function saveArtifact(
  ref: SessionRef,
  kind: string,
  data: Uint8Array,
  extension: Extension = "json",
) {
  const checksum = sha256(data);
  const uri = URI_PREFIX + sha256(`${kind}:${extension}:${checksum}`);
  const manifest: Manifest = {
    uri,
    kind,
    extension,
    content_type: CONTENT_TYPES[extension],
    size: data.length,
    sha256: checksum,
  };
  const dir = artifactDir(ref, uri);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "body"), data);
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest));
  return uri;
}

export const saveJson = (ref: SessionRef, kind: string, value: unknown) =>
  saveArtifact(ref, kind, new TextEncoder().encode(sortedJson(value)));

/** Reads an artifact of this session, or throws 404 for any other URI. */
export async function readArtifact(ref: SessionRef, uri: string) {
  const dir = artifactDir(ref, uri);
  try {
    const manifest: Manifest = JSON.parse(
      await readFile(path.join(dir, "manifest.json"), "utf8"),
    );
    const bytes = new Uint8Array(await readFile(path.join(dir, "body")));
    return { manifest, bytes };
  } catch {
    throw notFound("The artifact");
  }
}

/** The session state Atlas's tools keep: `last_discovery_uri` and friends. */
export async function updateSessionState(
  ref: SessionRef,
  delta: Record<string, string>,
) {
  const file = path.join(root(), sessionScope(ref), "state.json");
  await mkdir(path.dirname(file), { recursive: true });
  const state = await readSessionState(ref);
  await writeFile(file, JSON.stringify({ ...state, ...delta }));
}

export async function readSessionState(
  ref: SessionRef,
): Promise<Record<string, string>> {
  const file = path.join(root(), sessionScope(ref), "state.json");
  return JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
}
