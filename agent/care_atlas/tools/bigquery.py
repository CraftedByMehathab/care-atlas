"""Read BigQuery evidence for Discovery and demographics for the post-funding audit.

The SQL is fixed and the app supplies request values as query parameters. A
configured model is opt-in. The default planning reads the team's materialized
predictions and labels them separately from observed CDC estimates.
"""

import logging
import re

from google.cloud import bigquery
from opentelemetry import trace

from ..config import Settings

_LOG = logging.getLogger(__name__)
_TRACE = trace.get_tracer(__name__)
COUNTIES = frozenset({"28011", "28027", "28049", "28083", "28133", "28151"})
HEALTH = "cdc_tract_health_utilization"
HOUSEHOLDS = "acs_income_and_device_ownership"
BROADBAND = "fcc_broadband_coverage_by_tract"
FEATURES = "v_ms_track2_features"
PLAN = "t_ms_track2_grant_plan"
CLINICS = "active_health_facilities_registry"
CLOSURES = "historical_facility_closures_10yr"

# Only predictor columns enter the model call. GEOID is carried through as a
# result key. The observed checkup gap and audit demographics stay outside SQL input.
_PREDICTORS = """unserved_bsl_share, underserved_bsl_share,
    no_internet_share, cellular_only_share, no_device_share, no_vehicle_rate,
    poverty_rate, uninsured_adults_pct, diabetes_pct, rural_urban_context,
    nearest_safety_net_km, closed_facility_within_25km"""
_AUDIT = ("audit_black_share", "audit_hispanic_share", "audit_asian_share",
          "audit_indigenous_share", "audit_white_share")


class EvidenceQueries:
    """Query approved sources with typed parameters, a bytes cap and a job deadline."""

    def __init__(self, settings: Settings):
        self.settings = settings

    def source(self, table: str) -> str:
        """Return the qualified ID used in fixed SQL and source citations.

        Args:
            table: An identifier selected by application code or validated config.

        Returns:
            The project, dataset and table/model identifier joined by periods.
        """
        return f"{self.settings.project_id}.{self.settings.dataset_id}.{table}"

    def _select(self, sql: str, parameters: list, request_id: str) -> tuple[list[dict], str]:
        settings = self.settings
        config = bigquery.QueryJobConfig(
            query_parameters=parameters, use_legacy_sql=False, maximum_bytes_billed=134_217_728,
            job_timeout_ms=20_000, labels={"app": "careatlas", "request_id": request_id[:63]},
        )
        with _TRACE.start_as_current_span("bigquery.read") as span:
            with bigquery.Client(project=settings.project_id, location=settings.bigquery_location) as client:
                job = client.query(sql, job_config=config, timeout=10, job_retry=None)
                span.set_attribute("bigquery.job_id", job.job_id)
                _LOG.info("bigquery_read", extra={"request_id": request_id, "bigquery_job_id": job.job_id})
                rows = [dict(row) for row in job.result(timeout=25, max_results=66)]
        return rows, job.job_id

    def discover(self, geoid: str, county_fips: str, request_id: str) -> dict:
        """Read up to 65 covered tracts from the team's planning data.

        The job is read-only, bounded, and returns no audit demographics. Treat
        FCC counts as modeled serviceable locations and ACS counts as households.

        Args:
            geoid: An 11-digit Mississippi GEOID or empty string.
            county_fips: A covered five-digit FIPS code or empty string.
            request_id: Server-generated correlation ID for logs and BigQuery.

        Returns:
            Tract facts with source IDs, geography, and the executed query job ID.

        Raises:
            ValueError: The scope is invalid or the result has too many or duplicate tracts.
            GoogleAPICallError: BigQuery could not complete the read-only query.
        """
        if geoid and not re.fullmatch(r"28[0-9]{9}", geoid):
            raise ValueError("Use an 11-digit Mississippi census tract GEOID.")
        if county_fips and county_fips not in COUNTIES:
            raise ValueError("Use a covered five-digit Mississippi county FIPS code.")
        if geoid and county_fips and not geoid.startswith(county_fips):
            raise ValueError("The tract and county selections do not match.")
        p, f, a, h, b = (self.source(t) for t in (PLAN, FEATURES, HOUSEHOLDS, HEALTH, BROADBAND))
        params = [bigquery.ScalarQueryParameter("geoid", "STRING", geoid),
                  bigquery.ScalarQueryParameter("county", "STRING", county_fips),
                  bigquery.ArrayQueryParameter("counties", "STRING", sorted(COUNTIES))]
        records, job_id = self._select(f"""
            SELECT f.census_tract_geoid AS geoid, f.county_fips, f.county_name,
              h.measurement_year, ROUND(100*h.routine_checkup_within_1yr_pct, 2) AS routine_checkup_pct,
              ROUND(100*h.state_mean_checkup_pct, 2) AS state_mean_checkup_pct,
              f.checkup_gap_pct_pts AS observed_gap_pp, p.predicted_gap_rf AS predicted_gap_pp,
              p.top_driver_1, p.attribution_1, p.top_driver_2, p.attribution_2, p.top_driver_3, p.attribution_3,
              p.track2_grant_bucket AS source_plan_bucket, p.funded_wireline_bsls AS source_plan_wireline_bsls,
              p.funded_lte_tablet_kits AS source_plan_tablet_kits, p.estimated_grant_cost_usd AS source_plan_cost_usd,
              a.total_households, a.hh_cellular_data_only_count, a.hh_no_computing_device_count,
              a.hh_no_internet_access_count, a.no_vehicle_rate, a.poverty_rate, b.total_bsl_locations,
              b.unserved_bsl_under_25_3_count, f.nearest_safety_net_name, f.nearest_safety_net_km,
              f.nearest_closed_facility_name, f.nearest_closure_km, f.closed_facility_within_25km
            FROM `{f}` f JOIN `{p}` p USING (census_tract_geoid)
              JOIN `{a}` a USING (census_tract_geoid) JOIN `{h}` h USING (census_tract_geoid)
              JOIN `{b}` b USING (census_tract_geoid)
            WHERE f.state_code = 'MS' AND f.county_fips IN UNNEST(@counties)
              AND (@geoid = '' OR f.census_tract_geoid = @geoid)
              AND (@county = '' OR f.county_fips = @county)
            ORDER BY geoid LIMIT 66
        """, params, request_id)
        if len(records) > 65 or len({r["geoid"] for r in records}) != len(records):
            raise ValueError("The covered evidence contains duplicate tracts or exceeds the 65-tract scope.")
        for row in records:
            row["drivers"] = [
                {"feature": feature, "signed_contribution_pp": weight}
                for rank in range(1, 4)
                if (feature := row.pop(f"top_driver_{rank}")) and
                (weight := row.pop(f"attribution_{rank}")) is not None
            ]
            for rank in range(1, 4):
                row.pop(f"attribution_{rank}", None)
        return {"rows": records, "sources": [self.source(t) for t in
                (HEALTH, HOUSEHOLDS, BROADBAND, CLINICS, CLOSURES, FEATURES, PLAN)],
                "bigquery_job_id": job_id, "prediction_source": "materialized_team_plan",
                "geo_scope": {"geoid": geoid, "county_fips": county_fips}}

    def explain(self, geoid: str, request_id: str) -> dict:
        """Explain one tract with the configured data-owner-approved BQML model.

        Args:
            geoid: An exact 11-digit Mississippi tract GEOID.
            request_id: Server-generated query correlation ID.

        Returns:
            The model and feature-view IDs, predicted gap and signed drivers in
            percentage points. Missing model configuration returns unavailable.

        Raises:
            ValueError: The tract is invalid or appears more than once.
            GoogleAPICallError: The configured model or query could not be executed.
        """
        model = self.settings.explain_model_id
        if not model:
            return {"status": "unavailable", "reason": "A live explanation model is awaiting data-owner approval."}
        if not re.fullmatch(r"28[0-9]{9}", geoid):
            raise ValueError("Use an 11-digit Mississippi census tract GEOID.")
        rows, job_id = self._select(f"""
          SELECT census_tract_geoid AS geoid, predicted_checkup_gap_pct_pts AS predicted_gap_pp,
              top_feature_attributions AS drivers
          FROM ML.EXPLAIN_PREDICT(MODEL `{self.source(model)}`,
            (SELECT f.census_tract_geoid, {_PREDICTORS}
             FROM `{self.source(FEATURES)}` f
             WHERE f.state_code = 'MS' AND f.census_tract_geoid = @geoid
               AND EXISTS (SELECT 1 FROM `{self.source(PLAN)}` p
                           WHERE p.census_tract_geoid = f.census_tract_geoid)),
            STRUCT(3 AS top_k_features)) LIMIT 2
        """, [bigquery.ScalarQueryParameter("geoid", "STRING", geoid)], request_id)
        if len(rows) > 1:
            raise ValueError("The live explanation has duplicate tract rows.")
        return {"status": "ok" if rows else "not_found", "rows": rows,
                "model_id": self.source(model), "feature_view": self.source(FEATURES), "bigquery_job_id": job_id}

    def model_metrics(self, request_id: str) -> dict:
        """Report stored regression evaluation metrics for the approved BigQuery model.

        Args:
            request_id: Server-generated query correlation ID.

        Returns:
            Mean absolute error, mean squared error and R² with the model and job
            IDs. Missing model configuration returns an unavailable reason.
        """
        model = self.settings.explain_model_id
        if not model:
            return {"status": "unavailable", "reason": "Model metrics are awaiting a data-owner-approved model."}
        rows, job_id = self._select(f"""
            SELECT mean_absolute_error, mean_squared_error, r2_score
            FROM ML.EVALUATE(MODEL `{self.source(model)}`) LIMIT 1
        """, [], request_id)
        return {"status": "ok" if rows else "not_found", "metrics": rows[0] if rows else {},
                "model_id": self.source(model), "bigquery_job_id": job_id,
                "note": "Regression metrics alone do not establish absence of target leakage."}

    def audit(self, funded_geoids: list[str], request_id: str) -> dict:
        """Read audit-only demographics after funding and compare tract means.

        Args:
            funded_geoids: The frozen funded set from deterministic Allocation.
            request_id: Server-generated query correlation ID.

        Returns:
            Group-level shares, tract denominators and percentage-point deltas.
            An empty funded cohort returns an unavailable reason without a query.
        """
        if not funded_geoids:
            return {"status": "unavailable", "reason": "No funded tracts", "groups": []}
        expressions = []
        for field in _AUDIT:
            expressions.extend((f"AVG({field}) AS {field}_baseline", f"COUNT({field}) AS {field}_baseline_n",
                                f"AVG(IF(funded,{field},NULL)) AS {field}_selected",
                                f"COUNTIF(funded AND {field} IS NOT NULL) AS {field}_selected_n"))
        rows, job_id = self._select(f"""
          SELECT {', '.join(expressions)} FROM (
            SELECT {', '.join(_AUDIT)}, a.census_tract_geoid IN UNNEST(@funded) AS funded
            FROM `{self.source(HOUSEHOLDS)}` a
            WHERE a.state_code = 'MS' AND EXISTS (SELECT 1 FROM `{self.source(PLAN)}` p
              WHERE p.census_tract_geoid = a.census_tract_geoid))
        """, [bigquery.ArrayQueryParameter("funded", "STRING", funded_geoids)], request_id)
        groups = []
        for field in _AUDIT:
            row = rows[0]
            selected, baseline = row[f"{field}_selected"], row[f"{field}_baseline"]
            groups.append({"metric": field, "selected_share": selected, "baseline_share": baseline,
                           "selected_denominator": row[f"{field}_selected_n"],
                           "baseline_denominator": row[f"{field}_baseline_n"],
                           "delta_pp": round(100 * (selected - baseline), 2)
                           if selected is not None and baseline is not None else None})
        available = any(group["delta_pp"] is not None for group in groups)
        return {"status": "available" if available else "unavailable", "groups": groups,
                "reason": None if available else "No comparable audit fields", "bigquery_job_id": job_id,
                "comparison_scope": "Unweighted tract shares in the covered Mississippi sample"}
