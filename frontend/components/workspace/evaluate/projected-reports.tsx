import { ValueLabel } from "@/components/value-label";
import type { ProjectedReports } from "@/lib/contract/types";
import { formatPp, formatShare, formatUsd } from "@/lib/money";

const METRICS: Record<string, string> = {
  audit_black_share: "Black residents",
  audit_hispanic_share: "Hispanic residents",
  audit_white_share: "White residents",
  audit_asian_share: "Asian residents",
  audit_indigenous_share: "Indigenous residents",
};

/** Spending, reach and the equity audit for one run. Projections carry the Estimated label. */
export function ProjectedReportsView({
  reports,
  sequence,
}: {
  reports: ProjectedReports;
  sequence: number;
}) {
  const audit = reports.equity_audit;
  return (
    <>
      <section
        aria-labelledby="spending-title"
        className="flex flex-col gap-3 rounded-lg bg-card p-5"
      >
        <h2 id="spending-title" className="flex items-center gap-2 font-medium">
          Spending by intervention, run {sequence}{" "}
          <ValueLabel kind="Estimated" />
        </h2>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            [
              "Wireline subsidies",
              reports.spending_by_intervention.wireline_subsidy,
            ],
            ["Tablet kits", reports.spending_by_intervention.tablet_kit],
            ["Proposed", reports.proposed_cents],
            ["Remaining", reports.remaining_cents],
          ].map(([term, cents]) => (
            <div key={term}>
              <dt className="text-xs text-muted-foreground">{term}</dt>
              <dd className="font-mono text-lg tabular-nums">
                {formatUsd(cents as number)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          <span className="font-medium">Estimated household reach: </span>
          {reports.estimated_household_reach === null ? (
            <span className="text-muted-foreground">
              Unavailable. {reports.reach_unavailable_reason}
            </span>
          ) : (
            reports.estimated_household_reach.toLocaleString("en-US")
          )}
        </p>
      </section>

      <section
        aria-labelledby="audit-title"
        className="flex flex-col gap-3 rounded-lg bg-card p-5"
      >
        <h2 id="audit-title" className="font-medium">
          Equity audit, run {sequence}
        </h2>
        {audit.status === "unavailable" ? (
          <p className="text-muted-foreground" data-testid="audit-unavailable">
            Unavailable: {audit.reason}.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {audit.comparison_scope}. Audit fields never enter ranking.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Group
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right font-medium"
                    >
                      Funded tracts
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right font-medium"
                    >
                      Covered sample
                    </th>
                    <th
                      scope="col"
                      className="py-2 pl-3 text-right font-medium"
                    >
                      Difference
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {audit.groups.map((group) => (
                    <tr key={group.metric}>
                      <th
                        scope="row"
                        className="py-2 pr-3 text-left font-normal"
                      >
                        {METRICS[group.metric] ?? group.metric}
                      </th>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {group.selected_share === null
                          ? "Unavailable"
                          : formatShare(group.selected_share)}
                        <span className="block text-xs text-muted-foreground">
                          of {group.selected_denominator} tracts
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {group.baseline_share === null
                          ? "Unavailable"
                          : formatShare(group.baseline_share)}
                        <span className="block text-xs text-muted-foreground">
                          of {group.baseline_denominator} tracts
                        </span>
                      </td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums">
                        {group.delta_pp === null
                          ? "Unavailable"
                          : formatPp(group.delta_pp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Differences describe the funded cohort; they are not causal.
            </p>
          </>
        )}
      </section>
    </>
  );
}
