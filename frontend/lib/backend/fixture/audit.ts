/**
 * Fixture equity audit, mirroring `EvidenceQueries.audit` in
 * agent/care_atlas/tools/bigquery.py: unweighted tract means of audit-only
 * shares, funded tracts against the covered Mississippi sample. Audit
 * demographics come from a separate file and never reach ranking.
 */
import demographics from "@/fixtures/atlas/audit-demographics.json";
import type { AuditArtifact } from "@/lib/backend/artifacts";

const FIELDS = [
  "audit_black_share",
  "audit_hispanic_share",
  "audit_white_share",
] as const;
const byGeoid = demographics as Record<string, Record<string, number | null>>;

function mean(values: (number | null | undefined)[]) {
  const present = values.filter((v): v is number => typeof v === "number");
  const average = present.length
    ? present.reduce((sum, v) => sum + v, 0) / present.length
    : null;
  return { average, count: present.length };
}

export function auditFundedCohort(fundedGeoids: string[]): AuditArtifact {
  if (!fundedGeoids.length) {
    return { status: "unavailable", reason: "No funded tracts", groups: [] };
  }
  const funded = new Set(fundedGeoids);
  const all = Object.entries(byGeoid);
  const groups = FIELDS.map((field) => {
    const baseline = mean(all.map(([, row]) => row[field]));
    const selected = mean(
      all.filter(([g]) => funded.has(g)).map(([, row]) => row[field]),
    );
    const delta =
      selected.average !== null && baseline.average !== null
        ? Number((100 * (selected.average - baseline.average)).toFixed(2))
        : null;
    return {
      metric: field,
      selected_share: selected.average,
      baseline_share: baseline.average,
      selected_denominator: selected.count,
      baseline_denominator: baseline.count,
      delta_pp: delta,
    };
  });
  const available = groups.some((g) => g.delta_pp !== null);
  return {
    status: available ? "available" : "unavailable",
    groups,
    reason: available ? null : "No comparable audit fields",
    comparison_scope:
      "Unweighted tract shares in the covered Mississippi sample",
  };
}
