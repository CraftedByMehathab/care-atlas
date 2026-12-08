export const usd = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

export const usdShort = (cents: number) => {
  const d = cents / 100;
  if (Math.abs(d) >= 1_000_000) return `$${(d / 1_000_000).toFixed(d % 100_000 === 0 ? 1 : 2)}M`;
  if (Math.abs(d) >= 1_000) return `$${Math.round(d / 1_000)}K`;
  return `$${Math.round(d)}`;
};

/** Signed difference in percentage points, written "+3.9 pts", with a true minus sign. */
export const pts = (v: number, digits = 1) => {
  const r = Number(v.toFixed(digits));
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(digits)} pts`;
};

/**
 * A checkup gap (state rate minus tract rate, in points) as words.
 * Positive gaps are below the state rate, so no sign needs interpreting.
 */
export const vsState = (gapPp: number, long = false) => {
  const r = Number(gapPp.toFixed(1));
  if (r === 0) return long ? "at the state rate" : "at state rate";
  return `${Math.abs(r).toFixed(1)} ${long ? "pts " : ""}${r > 0 ? "below" : "above"}${long ? " the state rate" : ""}`;
};

/** True when a gap rounds to below the state rate. */
export const isBelow = (gapPp: number) => Number(gapPp.toFixed(1)) > 0;

/** The tract's checkup rate implied by a gap, e.g. "81.1%". Benchmark is a 0–1 share. */
export const checkupRate = (benchmarkShare: number | null, gapPp: number) =>
  benchmarkShare === null ? "n/a" : `${(benchmarkShare * 100 - gapPp).toFixed(1)}%`;

/** A model driver's effect on the predicted rate. A positive gap contribution lowers the rate. */
export const driverEffect = (contributionPp: number) => {
  const r = Number(contributionPp.toFixed(2));
  return r === 0 ? "no effect" : `${r > 0 ? "lowers" : "raises"} ${Math.abs(r).toFixed(2)} pts`;
};

export const pct = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;

export const num = (n: number) => n.toLocaleString("en-US");

export const FEATURE_LABELS: Record<string, string> = {
  unserved_bsl_share: "Locations without broadband",
  no_internet_share: "Households without internet",
  cellular_only_share: "Cellular-only households",
  no_device_share: "Households without a device",
  no_vehicle_share: "Households without a vehicle",
  poverty_rate: "Poverty rate",
  uninsured_adults_pct: "Uninsured adults",
  nearest_safety_net_km: "Distance to safety-net clinic",
  rural_urban_context: "Rural tract",
  // Features the live linear model (m_ms_track2_linear) returns as drivers
  // that the fixture model does not use.
  diabetes_pct: "Adults with diabetes",
  /** Locations served at 25/3 Mbps but below 100/20 Mbps. */
  underserved_bsl_share: "Locations with slow broadband",
  closed_facility_within_25km: "Facility closure within 25 km",
  /** The live tables' name for the fixture's no_vehicle_share. */
  no_vehicle_rate: "Households without a vehicle",
};

export const INTERVENTION_LABELS: Record<string, string> = {
  wireline_subsidy: "Wireline subsidy",
  tablet_kit: "Tablet kit",
  none: "None fits",
};
