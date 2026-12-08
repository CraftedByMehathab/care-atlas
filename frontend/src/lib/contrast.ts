import type { EvidenceRow } from "./types";

const share = (n: number, d: number) => (d ? n / d : 0);

/**
 * Picks the demo's two contrasting tracts: one wireline candidate and one
 * tablet candidate whose predicted gaps are within 0.3 pp of each other and
 * clearly above the benchmark. Among those pairs it takes the one whose
 * barriers differ most (unserved share on one side, no-device share on the
 * other). Falls back to the closest pair on predicted gap.
 */
export function contrastingPair(rows: EvidenceRow[]): [EvidenceRow, EvidenceRow] | null {
  const w = rows.filter((e) => e.recommendation === "wireline_subsidy");
  const d = rows.filter((e) => e.recommendation === "tablet_kit");
  if (!w.length || !d.length) return null;
  let best: [EvidenceRow, EvidenceRow] | null = null;
  let bestScore = -1;
  let closest: [EvidenceRow, EvidenceRow] = [w[0], d[0]];
  for (const a of w)
    for (const b of d) {
      const gap = Math.abs(a.predicted_gap_pp - b.predicted_gap_pp);
      if (gap < Math.abs(closest[0].predicted_gap_pp - closest[1].predicted_gap_pp)) closest = [a, b];
      if (gap > 0.3 || a.predicted_gap_pp < 0.5 || b.predicted_gap_pp < 0.5) continue;
      const score =
        share(a.inputs.unserved_bsl_count, a.inputs.total_bsl_locations) + share(b.inputs.hh_no_device_count, b.inputs.total_households);
      if (score > bestScore) {
        bestScore = score;
        best = [a, b];
      }
    }
  return best ?? closest;
}
