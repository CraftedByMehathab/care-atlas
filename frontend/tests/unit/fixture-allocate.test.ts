/**
 * Keeps the fixture backend's TypeScript allocation identical to the agent's
 * Python `planning.allocate()`. The expected files come from
 * scripts/build_atlas_fixtures.py, which runs the Python code itself.
 */
import { describe, expect, test } from "vitest";
import discovery from "@/fixtures/atlas/discovery.json";
import python0 from "@/fixtures/atlas/parity/allocation-0.json";
import python140 from "@/fixtures/atlas/parity/allocation-140000000.json";
import python200 from "@/fixtures/atlas/parity/allocation-200000000.json";
import type { DiscoveryArtifact } from "@/lib/backend/artifacts";
import { allocate } from "@/lib/backend/fixture/allocate";

const rows = (discovery as DiscoveryArtifact).rows;

describe("fixture allocation matches the agent's Python allocation", () => {
  test.each([
    ["$2,000,000", 200_000_000, python200],
    ["$1,400,000", 140_000_000, python140],
    ["$0, the empty funded cohort", 0, python0],
  ])(
    "at %s: same rows, order, statuses, reasons and totals",
    (_, cents, expected) => {
      expect(allocate(rows, cents)).toEqual(expected);
    },
  );

  test("funded costs plus remaining equal the budget at an odd amount", () => {
    const run = allocate(rows, 123_456_789);
    const funded = run.rows.reduce((sum, row) => sum + row.cost_cents, 0);
    expect(funded + run.remaining_cents).toBe(123_456_789);
  });
});
