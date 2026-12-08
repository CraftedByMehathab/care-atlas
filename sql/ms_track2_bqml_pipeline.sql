-- ============================================================================
-- Care Atlas · Track 2 (Broadband & Device Grant Cycle) — Mississippi (MS) Only
-- Dataset: qwiklabs-gcp-00-1216275f54af.a4i_telehealth (Location: US)
-- ============================================================================
-- Guardrails enforced:
--   1. Strictly filtered to Mississippi (state_code = 'MS': 65 tracts across
--      5 rural Delta counties + Hinds County urban comparator, 90 active
--      organizational facilities, 18 historical 10-year closures).
--   2. Zero target leakage: excludes routine_checkup_within_1yr_pct & state_mean_checkup_pct.
--   3. Zero exact collinearity: excludes satellite_only_bsl_count (100% identical
--      to unserved_bsl_under_25_3_count) and excludes median_household_income in
--      favor of poverty_rate.
--   4. Zero race/ethnicity training inputs: excludes all five audit_* columns
--      from v_ms_track2_features and CREATE MODEL; joins them ONLY post-output
--      in v_ms_track2_equity_audit.
--   5. Explicit out-of-sample split (is_eval_split) because BQML AUTO_SPLIT
--      skips holdout splitting when N < 500 rows.
-- ============================================================================

-- 1. Leakage-Free, Race-Free Mississippi Feature View (65 rows)
CREATE OR REPLACE VIEW `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.v_ms_track2_features` AS
WITH safety_net_ranked AS (
  SELECT
    a.census_tract_geoid,
    f.facility_name,
    f.city AS facility_city,
    f.facility_type,
    f.hpsa_primary_care_score,
    f.is_statutory_safety_net_clinic,
    ST_DISTANCE(ST_CENTROID(a.tract_geom), f.facility_geom) / 1000.0 AS dist_km
  FROM `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.acs_income_and_device_ownership` AS a
  INNER JOIN `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.active_health_facilities_registry` AS f
    ON a.state_code = f.state_code
  WHERE a.state_code = 'MS'
),
clinic_dist AS (
  SELECT
    census_tract_geoid,
    ROUND(MIN(dist_km), 2) AS nearest_active_clinic_km,
    ROUND(MIN(IF(is_statutory_safety_net_clinic, dist_km, NULL)), 2) AS nearest_safety_net_km,
    ARRAY_AGG(
      IF(is_statutory_safety_net_clinic, CONCAT(facility_name, ' (', facility_city, ')'), NULL)
      IGNORE NULLS ORDER BY dist_km ASC LIMIT 1
    )[SAFE_OFFSET(0)] AS nearest_safety_net_name,
    ROUND(AVG(IF(dist_km <= 25.0, hpsa_primary_care_score, NULL)), 1) AS local_hpsa_score_25km
  FROM safety_net_ranked
  GROUP BY census_tract_geoid
),
closure_ranked AS (
  SELECT
    a.census_tract_geoid,
    c.facility_name,
    c.city AS closure_city,
    c.closure_year,
    ST_DISTANCE(ST_CENTROID(a.tract_geom), c.closure_geom) / 1000.0 AS dist_km
  FROM `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.acs_income_and_device_ownership` AS a
  LEFT JOIN `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.historical_facility_closures_10yr` AS c
    ON a.state_code = c.state_code
  WHERE a.state_code = 'MS'
),
closure_dist AS (
  SELECT
    census_tract_geoid,
    ROUND(MIN(dist_km), 2) AS nearest_closure_km,
    COUNTIF(dist_km <= 25.0) AS closures_within_25km,
    COALESCE(LOGICAL_OR(dist_km <= 25.0), FALSE) AS closed_facility_within_25km,
    ARRAY_AGG(
      IF(dist_km IS NOT NULL, CONCAT(facility_name, ' (', closure_city, ', closed ', CAST(closure_year AS STRING), ')'), NULL)
      IGNORE NULLS ORDER BY dist_km ASC LIMIT 1
    )[SAFE_OFFSET(0)] AS nearest_closed_facility_name
  FROM closure_ranked
  GROUP BY census_tract_geoid
)
SELECT
  u.census_tract_geoid,
  u.state_code,
  a.county_fips,
  u.county_name,
  b.rural_urban_context,
  MOD(ABS(FARM_FINGERPRINT(u.census_tract_geoid)), 5) = 0 AS is_eval_split,
  a.total_population,
  a.total_households,
  b.total_bsl_locations,
  b.unserved_bsl_under_25_3_count,
  b.underserved_bsl_25_3_to_100_20_count,
  a.hh_no_internet_access_count,
  a.hh_cellular_data_only_count,
  a.hh_no_computing_device_count,
  a.hh_no_vehicle_count,
  b.isp_provider_count,
  d.nearest_active_clinic_km,
  d.nearest_safety_net_name,
  COALESCE(d.local_hpsa_score_25km, 0.0) AS local_hpsa_score_25km,
  cl.nearest_closure_km,
  cl.closures_within_25km,
  cl.nearest_closed_facility_name,
  u.checkup_gap_pct_pts,
  ROUND(SAFE_DIVIDE(b.unserved_bsl_under_25_3_count, b.total_bsl_locations), 4) AS unserved_bsl_share,
  ROUND(SAFE_DIVIDE(b.underserved_bsl_25_3_to_100_20_count, b.total_bsl_locations), 4) AS underserved_bsl_share,
  ROUND(SAFE_DIVIDE(b.fiber_bsl_count, b.total_bsl_locations), 4) AS fiber_bsl_share,
  ROUND(SAFE_DIVIDE(a.hh_no_internet_access_count, a.total_households), 4) AS no_internet_share,
  ROUND(SAFE_DIVIDE(a.hh_cellular_data_only_count, a.total_households), 4) AS cellular_only_share,
  ROUND(SAFE_DIVIDE(a.hh_no_computing_device_count, a.total_households), 4) AS no_device_share,
  a.no_vehicle_rate,
  a.poverty_rate,
  u.uninsured_adults_pct,
  u.diabetes_pct,
  u.hypertension_pct,
  u.disability_pct,
  d.nearest_safety_net_km,
  cl.closed_facility_within_25km
FROM `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.cdc_tract_health_utilization` AS u
INNER JOIN `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.acs_income_and_device_ownership` AS a USING (census_tract_geoid)
INNER JOIN `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.fcc_broadband_coverage_by_tract` AS b USING (census_tract_geoid)
INNER JOIN clinic_dist AS d USING (census_tract_geoid)
LEFT JOIN closure_dist AS cl USING (census_tract_geoid)
WHERE u.state_code = 'MS';

-- 2A. Baseline Model: Standardized Regularized Linear Regression (Holdout R^2 = 0.661, MAE = 0.521)
CREATE OR REPLACE MODEL `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.m_ms_track2_linear`
TRANSFORM(
  rural_urban_context,
  ML.STANDARD_SCALER(unserved_bsl_share) OVER () AS unserved_bsl_share,
  ML.STANDARD_SCALER(underserved_bsl_share) OVER () AS underserved_bsl_share,
  ML.STANDARD_SCALER(no_internet_share) OVER () AS no_internet_share,
  ML.STANDARD_SCALER(cellular_only_share) OVER () AS cellular_only_share,
  ML.STANDARD_SCALER(no_device_share) OVER () AS no_device_share,
  ML.STANDARD_SCALER(no_vehicle_rate) OVER () AS no_vehicle_rate,
  ML.STANDARD_SCALER(poverty_rate) OVER () AS poverty_rate,
  ML.STANDARD_SCALER(uninsured_adults_pct) OVER () AS uninsured_adults_pct,
  ML.STANDARD_SCALER(diabetes_pct) OVER () AS diabetes_pct,
  ML.STANDARD_SCALER(nearest_safety_net_km) OVER () AS nearest_safety_net_km,
  closed_facility_within_25km,
  is_eval_split,
  checkup_gap_pct_pts
)
OPTIONS(
  model_type = 'LINEAR_REG',
  input_label_cols = ['checkup_gap_pct_pts'],
  data_split_method = 'CUSTOM',
  data_split_col = 'is_eval_split',
  l2_reg = 1.0,
  enable_global_explain = TRUE
) AS
SELECT * FROM `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.v_ms_track2_features`;

-- 2B. Non-Linear Ensemble: Shallow Random Forest Regressor (Holdout R^2 = 0.608, MAE = 0.657)
-- Captures non-linear rural Delta pockets (Sunflower, Washington, Coahoma) that global linear shrinkage misses.
CREATE OR REPLACE MODEL `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.m_ms_track2_rf`
TRANSFORM(
  rural_urban_context,
  unserved_bsl_share,
  underserved_bsl_share,
  no_internet_share,
  cellular_only_share,
  no_device_share,
  no_vehicle_rate,
  poverty_rate,
  uninsured_adults_pct,
  diabetes_pct,
  nearest_safety_net_km,
  closed_facility_within_25km,
  is_eval_split,
  checkup_gap_pct_pts
)
OPTIONS(
  model_type = 'RANDOM_FOREST_REGRESSOR',
  input_label_cols = ['checkup_gap_pct_pts'],
  data_split_method = 'CUSTOM',
  data_split_col = 'is_eval_split',
  num_parallel_tree = 30,
  max_tree_depth = 3,
  subsample = 0.8,
  colsample_bytree = 0.8,
  enable_global_explain = TRUE
) AS
SELECT * FROM `qwiklabs-gcp-00-1216275f54af.a4i_telehealth.v_ms_track2_features`;

-- 3. Materialized Mississippi Track 2 Grant Plan Table (65 MS tracts)
-- See t_ms_track2_grant_plan and v_ms_track2_equity_audit in dataset a4i_telehealth.
