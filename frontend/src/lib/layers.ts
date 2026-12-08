import { checkupRate, vsState } from "./format";
import type { EvidenceRow } from "./types";

export type LayerId = "predicted_gap" | "broadband" | "devices" | "facilities" | "interventions";
export type Provenance = "predicted" | "modeled" | "observed" | "conditional" | "simulated" | "fixture";

export interface Bin {
  label: string;
  color: string;
  /** Upper bound, exclusive. The last bin has none. */
  lt?: number;
}

export interface Layer {
  id: LayerId;
  label: string;
  short: string;
  provenance: Provenance;
  legendTitle: string;
  bins: Bin[];
  value: (e: EvidenceRow) => number;
  format: (e: EvidenceRow) => string;
}

const share = (n: number, d: number) => (d ? n / d : 0);
export const unservedShare = (e: EvidenceRow) => share(e.inputs.unserved_bsl_count, e.inputs.total_bsl_locations);
export const noDeviceShare = (e: EvidenceRow) => share(e.inputs.hh_no_device_count, e.inputs.total_households);
export const cellularOnlyShare = (e: EvidenceRow) => share(e.inputs.hh_cellular_only_count, e.inputs.total_households);
export const noInternetShare = (e: EvidenceRow) => share(e.inputs.hh_no_internet_count, e.inputs.total_households);
export const noVehicleShare = (e: EvidenceRow) => share(e.inputs.hh_no_vehicle_count, e.inputs.total_households);


/** DESIGN.md: amber is reserved for need, so interventions use neutral greys and are told apart by tone. */
export const INTERVENTION_COLORS = { wireline_subsidy: "#55635f", tablet_kit: "#a9b5b0", none: "#eef1ef" } as const;

export const LAYERS: Layer[] = [
  {
    id: "predicted_gap",
    label: "Predicted checkup rate",
    short: "Checkup rate",
    provenance: "predicted",
    legendTitle: "Predicted routine checkup rate, compared with the state rate",
    bins: [
      { label: "At or above the state rate", color: "#e3e7e4", lt: 0.05 },
      { label: "Up to 1 pt below state", color: "#f6ddb4", lt: 1 },
      { label: "1 to 2 pts below state", color: "#e4a050", lt: 2 },
      { label: "More than 2 pts below state", color: "#b4560f" },
    ],
    value: (e) => e.predicted_gap_pp,
    format: (e) => `Predicted checkup rate ${checkupRate(e.inputs.state_checkup_benchmark_pct, e.predicted_gap_pp)}, ${vsState(e.predicted_gap_pp, true)}`,
  },
  {
    id: "broadband",
    label: "Broadband availability",
    short: "Broadband",
    provenance: "modeled",
    legendTitle: "Locations without adequate broadband (below 25/3 Mbps)",
    bins: [
      { label: "Under 10%", color: "#eef1ef", lt: 0.1 },
      { label: "10–25%", color: "#d3dad6", lt: 0.25 },
      { label: "25–40%", color: "#a9b5b0", lt: 0.4 },
      { label: "40–60%", color: "#7a8985", lt: 0.6 },
      { label: "60% or more", color: "#4c5b57" },
    ],
    value: unservedShare,
    format: (e) => `${(unservedShare(e) * 100).toFixed(0)}% without broadband`,
  },
  {
    id: "devices",
    label: "Household device access",
    short: "Devices",
    provenance: "observed",
    legendTitle: "Households with no computing device",
    bins: [
      { label: "Under 5%", color: "#eef1ef", lt: 0.05 },
      { label: "5–10%", color: "#d3dad6", lt: 0.1 },
      { label: "10–15%", color: "#a9b5b0", lt: 0.15 },
      { label: "15–20%", color: "#7a8985", lt: 0.2 },
      { label: "20% or more", color: "#4c5b57" },
    ],
    value: noDeviceShare,
    format: (e) => `${(noDeviceShare(e) * 100).toFixed(0)}% without a device`,
  },
  {
    id: "facilities",
    label: "Facilities and closures",
    short: "Facilities",
    provenance: "observed",
    legendTitle: "Distance to nearest safety-net clinic",
    bins: [
      { label: "Under 5 km", color: "#eef1ef", lt: 5 },
      { label: "5–15 km", color: "#d3dad6", lt: 15 },
      { label: "15–25 km", color: "#a9b5b0", lt: 25 },
      { label: "25 km or more", color: "#7a8985" },
    ],
    value: (e) => e.inputs.nearest_safety_net_km,
    format: (e) => `${e.inputs.nearest_safety_net_km} km to safety-net clinic`,
  },
  {
    id: "interventions",
    label: "Recommended interventions",
    short: "Interventions",
    provenance: "fixture",
    legendTitle: "Suggested intervention by barrier",
    bins: [
      { label: "Wireline subsidy", color: INTERVENTION_COLORS.wireline_subsidy, lt: 1 },
      { label: "Tablet kit (conditional)", color: INTERVENTION_COLORS.tablet_kit, lt: 2 },
      { label: "No intervention fits", color: INTERVENTION_COLORS.none },
    ],
    value: (e) => (e.recommendation === "wireline_subsidy" ? 0 : e.recommendation === "tablet_kit" ? 1 : 2),
    format: (e) =>
      e.recommendation === "wireline_subsidy" ? "Wireline subsidy candidate" : e.recommendation === "tablet_kit" ? "Tablet kit candidate (conditional)" : "No intervention fits",
  },
];

export const layerById = (id: LayerId) => LAYERS.find((l) => l.id === id)!;

export function binColor(layer: Layer, e: EvidenceRow): string {
  const v = layer.value(e);
  for (const b of layer.bins) if (b.lt === undefined || v < b.lt) return b.color;
  return layer.bins[layer.bins.length - 1].color;
}
