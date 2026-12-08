import type { ReactNode } from "react";
import type { Provenance } from "@/lib/layers";

const TAG_TEXT: Record<Provenance, string> = {
  observed: "Measured",
  modeled: "Modeled",
  predicted: "Predicted",
  conditional: "Awaiting a check",
  simulated: "Simulated",
  fixture: "Placeholder",
};

const TAG_TITLE: Record<Provenance, string> = {
  observed: "Measured in a survey or registry (CDC PLACES, ACS, CMS NPPES).",
  modeled: "Modeled estimate from FCC broadband location tiers. Not a field measurement.",
  predicted: "Output of the prediction model. In this build the model is a placeholder.",
  conditional: "Depends on a verification that has not happened yet. No funds are committed.",
  simulated: "Example value for the demo. Nothing was measured.",
  fixture: "Produced by placeholder rules, costs or estimates that the team has not confirmed.",
};

/**
 * Says where a number comes from, at the point of use. Renders a small
 * coloured dot (explained by SourceKey and on hover); pass `word` to spell
 * the source out where the label must not be missed.
 */
export function Tag({ kind, children, word }: { kind: Provenance; children?: ReactNode; word?: boolean }) {
  if (word) {
    return (
      <span className={`tag tag-${kind}`} title={TAG_TITLE[kind]}>
        {children ?? TAG_TEXT[kind]}
      </span>
    );
  }
  const detail = typeof children === "string" ? ` (${children})` : "";
  return <span className={`src src-${kind}`} role="img" aria-label={`${TAG_TEXT[kind]}${detail}`} title={`${TAG_TEXT[kind]}${detail}. ${TAG_TITLE[kind]}`} />;
}

/** The always-visible key for the source dots. */
export function SourceKey() {
  return (
    <div className="srckey" aria-label="Where numbers come from">
      <span className="muted">Source</span>
      {(Object.keys(TAG_TEXT) as Provenance[]).map((k) => (
        <span key={k} title={TAG_TITLE[k]}>
          <i className={`src src-${k}`} aria-hidden="true" />
          {TAG_TEXT[k]}
        </span>
      ))}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const text: Record<string, string> = { funded: "Proposed", conditional: "Needs coverage check", deferred: "Deferred", ineligible: "Ineligible" };
  const title: Record<string, string> = {
    funded: "Your plan proposes funding this project. Nothing is awarded.",
    conditional: "A good match for tablet kits, but no money is committed until cellular coverage here is confirmed.",
    deferred: "A candidate that is not in your plan at this budget.",
  };
  return (
    <span className={`pill pill-${status}`} title={title[status]}>
      {text[status] ?? status}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}

export function Metric({ label, value, sub, tag }: { label: string; value: ReactNode; sub?: ReactNode; tag?: Provenance }) {
  return (
    <div className="metric">
      <div className="metric-label">
        <span>{label}</span>
        {tag && <Tag kind={tag} />}
      </div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

/** Horizontal bar with a centre line; positive values extend right. */
export function SignedBar({ value, max }: { value: number; max: number }) {
  const w = Math.min(50, (Math.abs(value) / (max || 1)) * 50);
  return (
    <span className="signedbar" aria-hidden="true">
      <span className={value >= 0 ? "pos" : "neg"} style={value >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
    </span>
  );
}
