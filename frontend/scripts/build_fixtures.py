"""Build the frontend's typed fixtures from the starter Parquet tables.

Run from the repository root:

    uv run --with duckdb --with numpy python frontend/scripts/build_fixtures.py \
        data <path to cb_2023_us_county_500k.shp> frontend/src/fixtures

What is real and what is a stand-in
- Tract inputs, facilities and closures come straight from data/*.parquet.
- Tract shapes come from `tract_geom`. State and county outlines come from the
  Census cartographic boundary file cb_2023_us_county_500k (public domain),
  which is not in this repository.
- Distances are haversine kilometres from the ACS tract point to facilities.
- `predicted_gap_pp` and `drivers` are a FIXTURE: an ordinary least squares fit
  on the 65 Mississippi tracts with the notebook section 13 feature list. It
  stands in for the BigQuery ML model and ML.EXPLAIN_PREDICT until the data
  owner publishes a model. The file records its leave-one-out error so the UI
  can state how weak it is.
"""
import json
import math
import sys

import duckdb
import numpy as np

data_dir, county_shp, out_dir = sys.argv[1:4]
con = duckdb.connect()
con.execute("install spatial; load spatial;")

# Map space: equirectangular, scaled by cos(latitude) so shapes are not stretched.
LON0, LON1, LAT0, LAT1 = -91.70, -88.05, 30.10, 35.05
W = 600.0
K = math.cos(math.radians((LAT0 + LAT1) / 2))
S = W / ((LON1 - LON0) * K)
H = round((LAT1 - LAT0) * S, 1)


def xy(lon, lat):
    return round((lon - LON0) * K * S, 2), round((LAT1 - lat) * S, 2)


def path(geojson):
    """GeoJSON geometry -> SVG path string plus its bounding box in map space."""
    parts, xs, ys = [], [], []

    def ring(r):
        pts = [xy(p[0], p[1]) for p in r]
        xs.extend(p[0] for p in pts)
        ys.extend(p[1] for p in pts)
        parts.append("M" + "L".join(f"{x},{y}" for x, y in pts) + "Z")

    def walk(g):
        t = g["type"]
        if t == "Polygon":
            for r in g["coordinates"]:
                ring(r)
        elif t == "MultiPolygon":
            for poly in g["coordinates"]:
                for r in poly:
                    ring(r)
        elif t == "GeometryCollection":
            for sub in g["geometries"]:
                walk(sub)

    walk(geojson)
    return "".join(parts), [min(xs), min(ys), max(xs), max(ys)]


q = f"""
select u.census_tract_geoid g, a.county_fips cf, replace(a.county_name,' County','') cn,
 b.rural_urban_context ctx, a.total_population pop, a.total_households hh, u.adults_18plus_count adults,
 u.checkup_gap_pct_pts gap, u.routine_checkup_within_1yr_pct chk, u.state_mean_checkup_pct bench,
 u.uninsured_adults_pct unins,
 b.total_bsl_locations bsl, b.unserved_bsl_under_25_3_count unserved, b.isp_provider_count isp,
 a.hh_no_internet_access_count nonet, a.hh_cellular_data_only_count cell,
 a.hh_no_computing_device_count nodev, a.hh_no_vehicle_count noveh,
 a.poverty_rate pov, a.poverty_status_denom_count povden, a.population_below_poverty_count povn,
 a.audit_black_share ab, a.audit_hispanic_share ah, a.audit_white_share aw,
 a.latitude lat, a.longitude lon,
 ST_AsGeoJSON(ST_SimplifyPreserveTopology(a.tract_geom, 0.0008)) gj
from '{data_dir}/cdc_tract_health_utilization.parquet' u
join '{data_dir}/acs_income_and_device_ownership.parquet' a using (census_tract_geoid)
join '{data_dir}/fcc_broadband_coverage_by_tract.parquet' b using (census_tract_geoid)
where u.state_code='MS' order by 1"""
try:
    cur = con.execute(q)
except duckdb.Error:
    # Older snapshots do not carry the observed rate and benchmark columns.
    q = q.replace("u.routine_checkup_within_1yr_pct chk, u.state_mean_checkup_pct bench,", "null chk, null bench,")
    cur = con.execute(q)
cols = [c[0] for c in cur.description]
rows = [dict(zip(cols, r)) for r in cur.fetchall()]

fac = con.execute(
    f"select latitude, longitude, facility_name, facility_type, is_statutory_safety_net_clinic, city "
    f"from '{data_dir}/active_health_facilities_registry.parquet' where state_code='MS'"
).fetchall()
clo = con.execute(
    f"select latitude, longitude, facility_name, prior_facility_type, closure_year, city "
    f"from '{data_dir}/historical_facility_closures_10yr.parquet' where state_code='MS'"
).fetchall()


def hav(lat1, lon1, lat2, lon2):
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


for r in rows:
    sn = min((f for f in fac if f[4]), key=lambda f: hav(r["lat"], r["lon"], f[0], f[1]))
    r["sn_km"] = round(hav(r["lat"], r["lon"], sn[0], sn[1]), 1)
    r["sn_name"] = sn[2]
    c = min(clo, key=lambda f: hav(r["lat"], r["lon"], f[0], f[1]))
    r["cl_km"] = round(hav(r["lat"], r["lon"], c[0], c[1]), 1)
    r["cl_name"], r["cl_year"], r["cl_city"] = c[2], c[4], c[5]
    r["unserved_bsl_share"] = r["unserved"] / r["bsl"]
    r["no_internet_share"] = r["nonet"] / r["hh"]
    r["cellular_only_share"] = r["cell"] / r["hh"]
    r["no_device_share"] = r["nodev"] / r["hh"]
    r["no_vehicle_share"] = r["noveh"] / r["hh"]

# Stand-in model. Audit demographics are deliberately absent from the features.
F = ["unserved_bsl_share", "no_internet_share", "cellular_only_share", "no_device_share",
     "no_vehicle_share", "pov", "unins", "sn_km"]
NAMES = ["unserved_bsl_share", "no_internet_share", "cellular_only_share", "no_device_share",
         "no_vehicle_share", "poverty_rate", "uninsured_adults_pct", "nearest_safety_net_km",
         "rural_urban_context"]
X = np.array([[r[f] for f in F] + [1.0 if r["ctx"] == "Rural" else 0.0] for r in rows])
y = np.array([r["gap"] for r in rows])


def fit(a, b):
    return np.linalg.lstsq(np.c_[a, np.ones(len(a))], b, rcond=None)[0]


w = fit(X, y)
mu = X.mean(0)
pred = np.c_[X, np.ones(len(X))] @ w
loo = []
for i in range(len(y)):
    m = np.ones(len(y), bool)
    m[i] = False
    loo.append(np.r_[X[i], 1] @ fit(X[m], y[m]))
loo = np.array(loo)
ss = ((y - y.mean()) ** 2).sum()
model = {
    "model_id": "fixture-ols-ms65-v1",
    "data_mode": "fixture",
    "kind": "Ordinary least squares stand-in for BigQuery ML LINEAR_REG",
    "target": "checkup_gap_pct_pts",
    "n": len(y),
    "features": NAMES,
    "coefficients": {n: round(float(c), 3) for n, c in zip(NAMES, w[:-1])},
    "loo_mae_pp": round(float(abs(y - loo).mean()), 2),
    "baseline_mae_pp": round(float(abs(y - y.mean()).mean()), 2),
    "loo_r2": round(float(1 - ((y - loo) ** 2).sum() / ss), 2),
    "in_sample_r2": round(float(1 - ((y - pred) ** 2).sum() / ss), 2),
    "residuals": [{"geoid": r["g"], "observed": round(float(y[i]), 2), "loo_predicted": round(float(loo[i]), 2)}
                  for i, r in enumerate(rows)],
}

tracts, tract_geo = [], {}
for i, r in enumerate(rows):
    contrib = (X[i] - mu) * w[:-1]
    idx = np.argsort(-abs(contrib))[:3]
    d, bbox = path(json.loads(r["gj"]))
    cx, cy = xy(r["lon"], r["lat"])
    tract_geo[r["g"]] = {"d": d, "bbox": bbox, "cx": cx, "cy": cy}
    tracts.append({
        "census_tract_geoid": r["g"],
        "tract_label": "Tract " + (str(int(r["g"][5:9])) + ("." + r["g"][9:] if r["g"][9:] != "00" else "")),
        "county_fips": r["cf"], "county_name": r["cn"], "rural_urban_context": r["ctx"],
        "total_population": r["pop"], "total_households": r["hh"], "adults_18plus": r["adults"],
        "observed_gap_pp": round(r["gap"], 2),
        "routine_checkup_pct": r["chk"], "state_checkup_benchmark_pct": r["bench"],
        "predicted_gap_pp": round(float(pred[i]), 2),
        "drivers": [{"feature": NAMES[j], "signed_contribution_pp": round(float(contrib[j]), 2)} for j in idx],
        "total_bsl_locations": r["bsl"], "unserved_bsl_count": r["unserved"], "isp_provider_count": r["isp"],
        "hh_no_internet_count": r["nonet"], "hh_cellular_only_count": r["cell"],
        "hh_no_device_count": r["nodev"], "hh_no_vehicle_count": r["noveh"],
        "poverty_rate": r["pov"], "poverty_denominator": r["povden"], "poverty_count": r["povn"],
        "uninsured_adults_pct": r["unins"],
        "nearest_safety_net_km": r["sn_km"], "nearest_safety_net_name": r["sn_name"],
        "nearest_closure_km": r["cl_km"], "nearest_closure_name": r["cl_name"],
        "nearest_closure_year": r["cl_year"], "nearest_closure_city": r["cl_city"],
        "audit_black_share": r["ab"], "audit_hispanic_share": r["ah"], "audit_white_share": r["aw"],
    })

covered = sorted({r["cf"] for r in rows})
crows = con.execute(
    f"select GEOID, NAME, ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.003)), "
    f"ST_X(ST_Centroid(geom)), ST_Y(ST_Centroid(geom)) from ST_Read('{county_shp}') where STATEFP='28' order by 1"
).fetchall()
counties = []
for fips, name, gj, lon, lat in crows:
    d, bbox = path(json.loads(gj))
    cx, cy = xy(lon, lat)
    counties.append({"county_fips": fips, "county_name": name, "covered": fips in covered,
                     "d": d, "bbox": bbox, "cx": cx, "cy": cy})
state_gj = con.execute(
    f"select ST_AsGeoJSON(ST_SimplifyPreserveTopology(ST_Union_Agg(geom), 0.003)) from ST_Read('{county_shp}') where STATEFP='28'"
).fetchone()[0]
state_d, state_bbox = path(json.loads(state_gj))


def pt(lat, lon):
    x, y_ = xy(lon, lat)
    return {"x": x, "y": y_}


geo = {
    "source": {"tracts": "data/acs_income_and_device_ownership.parquet tract_geom (Census TIGER/Line)",
               "outlines": "US Census Bureau cartographic boundary file cb_2023_us_county_500k"},
    "width": W, "height": H,
    "state": {"d": state_d, "bbox": state_bbox},
    "counties": counties,
    "tracts": tract_geo,
    "facilities": [dict(pt(f[0], f[1]), name=f[2], facility_type=f[3], safety_net=bool(f[4]), city=f[5]) for f in fac],
    "closures": [dict(pt(c[0], c[1]), name=c[2], facility_type=c[3], closure_year=c[4], city=c[5]) for c in clo],
}

for name, obj in (("tracts", tracts), ("geo", geo), ("model", model)):
    with open(f"{out_dir}/{name}.json", "w") as fh:
        json.dump(obj, fh, separators=(",", ":"))

print({k: v for k, v in model.items() if k != "residuals"})
print(len(tracts), "tracts", len(counties), "counties", len(fac), "facilities", len(clo), "closures")
for nd, ce in ((0.08, 0.15), (0.06, 0.12), (0.05, 0.10), (0.05, 0.08), (0.04, 0.08)):
    for un in (0.25,):
        t = [r for r in tracts if r["predicted_gap_pp"] > 0 and r["hh_no_device_count"] / r["total_households"] >= nd
             and r["hh_cellular_only_count"] / r["total_households"] >= ce
             and r["unserved_bsl_count"] / r["total_bsl_locations"] < un]
        wl = [r for r in tracts if r["predicted_gap_pp"] > 0 and r["unserved_bsl_count"] / r["total_bsl_locations"] >= un]
        print("no_device>=", nd, "cell>=", ce, "tablet", len(t), "wireline", len(wl))
print("pred>0:", sum(1 for r in tracts if r["predicted_gap_pp"] > 0))
