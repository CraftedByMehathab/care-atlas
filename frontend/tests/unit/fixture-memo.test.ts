/**
 * The fixture memo CSV must match the agent's `reporting.render_proposal`
 * output, which scripts/build_atlas_fixtures.py saved for the $1.4M run.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import discovery from "@/fixtures/atlas/discovery.json";
import python140 from "@/fixtures/atlas/parity/allocation-140000000.json";
import type {
  AllocationArtifact,
  DiscoveryArtifact,
} from "@/lib/backend/artifacts";
import { memoCsv } from "@/lib/backend/fixture/memo";

test("the $1.4M memo CSV matches the Python export byte for byte", () => {
  const run = {
    ...python140,
    discovery_uri: "careatlas://artifact/" + "0".repeat(64),
  } as AllocationArtifact;
  const expected = readFileSync(
    "fixtures/atlas/parity/memo-140000000.csv",
    "utf8",
  );
  expect(memoCsv(run, discovery as DiscoveryArtifact)).toBe(expected);
});
