/**
 * Fixture board memo, ported from agent/care_atlas/reporting.py
 * `render_proposal`. The CSV matches the Python output byte for byte
 * (tests/unit/fixture-memo.test.ts). The PDF carries the same text without
 * the ReportLab bar chart and says it is a fixture export.
 */
import type {
  AllocationArtifact,
  DiscoveryArtifact,
  ProposalArtifact,
} from "@/lib/backend/artifacts";
import { textPdf } from "@/lib/backend/fixture/text-pdf";

const COLUMNS = [
  "geoid",
  "county_name",
  "intervention",
  "status",
  "unit",
  "candidate_units",
  "funded_units",
  "cost_cents",
  "reason_codes",
  "observed_gap_pp",
  "predicted_gap_pp",
  "drivers",
  "evidence_uri",
] as const;

/** Python's `format(value, "+g")`: six significant digits, no trailing zeros. */
function plusG(value: number) {
  const exponent = value === 0 ? 0 : Math.floor(Math.log10(Math.abs(value)));
  const digits =
    exponent < -4 || exponent >= 6
      ? value
          .toExponential(5)
          .replace(/\.?0+e/, "e")
          .replace(/e([+-])(\d)$/, "e$10$2")
      : String(Number(value.toPrecision(6)));
  return value >= 0 ? `+${digits}` : digits;
}

// Python's csv module quotes only fields with a comma, quote or line break.
function csvField(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// Gaps are floats in the agent: Python prints a whole float as "1.0" and keeps "-0.0".
function pyFloat(value: number | null) {
  if (value === null || !Number.isInteger(value)) return value;
  return Object.is(value, -0) ? "-0.0" : value.toFixed(1);
}

const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function memoCsv(run: AllocationArtifact, evidence: DiscoveryArtifact) {
  const byGeoid = new Map(evidence.rows.map((row) => [row.geoid, row]));
  const lines = [COLUMNS.join(",")];
  for (const row of run.rows) {
    const source = byGeoid.get(row.geoid)!;
    const values: Record<(typeof COLUMNS)[number], unknown> = {
      ...row,
      reason_codes: row.reason_codes.join(";"),
      observed_gap_pp: pyFloat(source.observed_gap_pp),
      predicted_gap_pp: pyFloat(source.predicted_gap_pp),
      drivers: source.drivers
        .map((d) => `${d.feature} (${plusG(d.signed_contribution_pp)} pp)`)
        .join("; "),
      evidence_uri: run.discovery_uri,
    };
    lines.push(COLUMNS.map((column) => csvField(values[column])).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export function renderMemo(
  run: AllocationArtifact,
  evidence: DiscoveryArtifact,
  allocationUri: string,
) {
  const wireline = run.rows
    .filter((row) => row.intervention === "wireline_subsidy")
    .reduce((sum, row) => sum + row.funded_units, 0);
  const conditional = run.rows
    .filter((row) => row.status === "conditional")
    .reduce((sum, row) => sum + row.candidate_units, 0);
  const chart = {
    "Proposed spending": run.proposed_cents,
    "Remaining budget": run.remaining_cents,
  };
  const proposal: Omit<ProposalArtifact, "pdf_uri" | "csv_uri"> = {
    allocation_uri: allocationUri,
    discovery_uri: run.discovery_uri,
    budget_cents: run.budget_cents,
    chart_cents: chart,
    funded_wireline_bsls: wireline,
    conditional_tablet_upper_bound: conditional,
    sources: evidence.sources,
    status: "draft",
  };
  const pdf = textPdf([
    "CareAtlas grant proposal (fixture export)",
    "Draft for planner review | Mississippi Track 2",
    `Proposed wireline subsidies cover ${wireline.toLocaleString("en-US")} modeled serviceable locations.`,
    `Up to ${conditional.toLocaleString("en-US")} tablet kits remain conditional on coverage and eligibility.`,
    `Budget: $${usd(run.budget_cents)}. Unit prices are demo assumptions.`,
    ...Object.entries(chart).map(
      ([label, cents]) => `${label}  $${usd(cents)}`,
    ),
    "Data sources",
    ...evidence.sources,
    "Use the companion CSV to trace each recommendation to its tract, rule and evidence.",
    `Rule ${run.rule_version} | costs ${run.cost_assumption_version}`,
  ]);
  return { proposal, pdf, csv: memoCsv(run, evidence) };
}
