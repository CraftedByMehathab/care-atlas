"""Build the workspace's fixture backend data with the agent's own planning code.

Run from the repository root:

    uv run --no-project --with reportlab==4.4.4 python frontend/scripts/build_atlas_fixtures.py

Inputs: frontend/fixtures/source/tracts.json, taken from the planning-workspace
prototype. Its tract facts come from data/*.parquet. Its predicted gaps and
drivers come from an ordinary least squares stand-in, not the BigQuery ML model.

Outputs in frontend/fixtures/atlas/:
- discovery.json: a Discovery artifact in the shape `EvidenceQueries.discover`
  returns, plus the snapshot ID the Discovery tool adds.
- audit-demographics.json: audit-only shares by GEOID. Discovery never returns
  them, so they stay out of ranking, as in the agent.
- parity/: results of `planning.allocate()` and the proposal CSV from
  `reporting.render_proposal()`. The TypeScript fixture must match them exactly.
"""

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "agent"))

from care_atlas.planning import allocate  # noqa: E402
from care_atlas.reporting import render_proposal  # noqa: E402

FIXTURES = ROOT / "frontend" / "fixtures"
SOURCES = [
    "data/cdc_tract_health_utilization.parquet",
    "data/acs_income_and_device_ownership.parquet",
    "data/fcc_broadband_coverage_by_tract.parquet",
    "data/active_health_facilities_registry.parquet",
    "data/historical_facility_closures_10yr.parquet",
    "fixture/ols-stand-in-predictions",
]
AUDIT = ("audit_black_share", "audit_hispanic_share", "audit_white_share")
PARITY_BUDGETS = (200_000_000, 140_000_000, 0)
# Any well-formed URI works: the CSV only echoes it.
DISCOVERY_URI = "careatlas://artifact/" + "0" * 64


def json_bytes(value: dict) -> bytes:
    """Encode like `artifacts.json_bytes`, so the snapshot ID is computed the same way."""
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False).encode()


def discovery_row(tract: dict) -> dict:
    """Map one prototype tract to the columns of the Discovery query."""
    households = tract["total_households"]
    return {
        "geoid": tract["census_tract_geoid"],
        "county_fips": tract["county_fips"],
        "county_name": tract["county_name"],
        "tract_label": tract["tract_label"],
        "routine_checkup_pct": round(100 * tract["routine_checkup_pct"], 2),
        "state_mean_checkup_pct": round(100 * tract["state_checkup_benchmark_pct"], 2),
        "observed_gap_pp": tract["observed_gap_pp"],
        "predicted_gap_pp": tract["predicted_gap_pp"],
        "drivers": tract["drivers"],
        "total_households": households,
        "hh_cellular_data_only_count": tract["hh_cellular_only_count"],
        "hh_no_computing_device_count": tract["hh_no_device_count"],
        "hh_no_internet_access_count": tract["hh_no_internet_count"],
        "no_vehicle_rate": round(tract["hh_no_vehicle_count"] / households, 4),
        "poverty_rate": tract["poverty_rate"],
        "total_bsl_locations": tract["total_bsl_locations"],
        "unserved_bsl_under_25_3_count": tract["unserved_bsl_count"],
        "nearest_safety_net_name": tract["nearest_safety_net_name"],
        "nearest_safety_net_km": tract["nearest_safety_net_km"],
        "nearest_closed_facility_name": tract["nearest_closure_name"],
        "nearest_closure_km": tract["nearest_closure_km"],
        "closed_facility_within_25km": tract["nearest_closure_km"] <= 25,
    }


def write(path: Path, value) -> None:
    path.write_text(json.dumps(value, indent=1, ensure_ascii=False) + "\n")


def main() -> None:
    tracts = json.loads((FIXTURES / "source" / "tracts.json").read_text())
    rows = [discovery_row(tract) for tract in sorted(tracts, key=lambda t: t["census_tract_geoid"])]
    discovery = {
        "rows": rows,
        "sources": SOURCES,
        "prediction_source": "fixture_ols_stand_in",
        "model_id": "fixture-ols-ms65-v1",
        "geo_scope": {"geoid": "", "county_fips": ""},
    }
    discovery["snapshot_id"] = hashlib.sha256(json_bytes({"rows": rows, "sources": SOURCES})).hexdigest()
    out = FIXTURES / "atlas"
    write(out / "discovery.json", discovery)
    write(out / "audit-demographics.json",
          {t["census_tract_geoid"]: {field: t.get(field) for field in AUDIT} for t in tracts})

    for budget in PARITY_BUDGETS:
        result = allocate(rows, budget)
        write(out / "parity" / f"allocation-{budget}.json", result)
        if budget == 140_000_000:
            run = {**result, "discovery_uri": DISCOVERY_URI}
            _, _, csv = render_proposal(run, discovery, "careatlas://artifact/" + "1" * 64)
            (out / "parity" / f"memo-{budget}.csv").write_bytes(csv)
    print(f"Wrote {len(rows)} tracts and {len(PARITY_BUDGETS)} parity allocations to {out}")


if __name__ == "__main__":
    main()
