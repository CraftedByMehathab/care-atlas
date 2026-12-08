import { ValueLabel } from "@/components/value-label";
import type { EvidenceResponse, EvidenceRow } from "@/lib/contract/types";
import { formatPp } from "@/lib/money";

const count = (value: number | null) =>
  value === null ? "Unavailable" : value.toLocaleString("en-US");
const pp = (value: number | null) =>
  value === null ? "Unavailable" : formatPp(value);

function Fact({
  term,
  children,
}: {
  term: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="text-right font-mono tabular-nums">{children}</dd>
    </div>
  );
}

/** One tract's evidence: gaps, drivers, households, modeled broadband, access and sources. */
export function EvidencePanel({
  row,
  evidence,
}: {
  row: EvidenceRow;
  evidence: EvidenceResponse;
}) {
  return (
    <article
      aria-labelledby="evidence-title"
      className="flex flex-col gap-4 rounded-lg bg-card p-5 text-sm"
    >
      <header>
        <h2 id="evidence-title" className="font-heading text-lg font-semibold">
          {row.tract_label}, {row.county_name} County
        </h2>
        <p className="font-mono text-xs text-muted-foreground">
          GEOID {row.census_tract_geoid}
        </p>
      </header>

      <dl>
        <Fact term="Observed checkup gap">{pp(row.observed_gap_pp)}</Fact>
        <Fact
          term={
            <>
              Predicted checkup gap <ValueLabel kind="Predicted" />
            </>
          }
        >
          {pp(row.predicted_gap_pp)}
        </Fact>
      </dl>

      <section aria-labelledby="drivers-title">
        <h3 id="drivers-title" className="font-medium">
          Strongest associated drivers
        </h3>
        <ul className="mt-1">
          {row.drivers.map((driver) => (
            <li
              key={driver.feature}
              className="flex justify-between gap-4 py-1"
            >
              <span>{driver.feature.replaceAll("_", " ")}</span>
              <span className="font-mono tabular-nums">
                {formatPp(driver.signed_contribution_pp)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-muted-foreground">
          Drivers are associations in the model, not causes.
        </p>
      </section>

      <dl>
        <Fact term="Households">{count(row.total_households)}</Fact>
        <Fact term="Cellular data only">
          {count(row.hh_cellular_data_only_count)}
        </Fact>
        <Fact term="No computing device">
          {count(row.hh_no_computing_device_count)}
        </Fact>
        <Fact term="No internet access">
          {count(row.hh_no_internet_access_count)}
        </Fact>
        <Fact
          term={
            <>
              Serviceable locations <ValueLabel kind="Modeled" />
            </>
          }
        >
          {count(row.total_bsl_locations)}
        </Fact>
        <Fact
          term={
            <>
              Unserved below 25/3 Mbps <ValueLabel kind="Modeled" />
            </>
          }
        >
          {count(row.unserved_bsl_under_25_3_count)}
        </Fact>
        <Fact term="Nearest safety-net clinic">
          {row.nearest_safety_net_km === null
            ? "Unavailable"
            : `${row.nearest_safety_net_km} km`}
        </Fact>
        <Fact term="Nearest closed facility">
          {row.nearest_closure_km === null
            ? "Unavailable"
            : `${row.nearest_closure_km} km`}
        </Fact>
      </dl>

      <section aria-labelledby="recommendation-title">
        <h3 id="recommendation-title" className="font-medium">
          In the selected run
        </h3>
        <p className="mt-1">{row.recommendation}.</p>
        <p className="mt-1 text-muted-foreground">
          {row.verification_status === "coverage_unverified"
            ? "Cellular coverage and household eligibility are unverified, so tablet kits stay conditional."
            : "No coverage verification is needed."}
        </p>
      </section>

      <section aria-labelledby="sources-title">
        <h3 id="sources-title" className="font-medium">
          Sources
        </h3>
        <ul className="mt-1 list-disc pl-5 text-citation">
          {row.evidence_refs.map((ref) => (
            <li key={ref.source_id}>{ref.label}</li>
          ))}
        </ul>
        <p
          className="mt-2 font-mono text-xs text-muted-foreground"
          data-testid="snapshot-id"
        >
          Snapshot {evidence.snapshot_id.slice(0, 12)}
          {evidence.model_id ? ` · model ${evidence.model_id}` : ""}
        </p>
      </section>
    </article>
  );
}
