"""Mississippi Track 2 Broadband & Device Grant Equity Planner (ADK Agent).

Built for Agents for Impact 2026 (`A4I2026-challenge-telehealth`) — Track 2:
State digital-equity office allocating wireline infrastructure subsidies vs.
LTE cellular tablet lending kits across Mississippi's 65 study census tracts
(5 rural Delta counties + Hinds County urban comparator).

Includes defense-in-depth ADK guardrails:
  - before_model_callback: PII/PHI & prompt-injection screening
  - before_tool_callback: read-only SQL enforcement, stale-model blocking,
    non-negative budget validation, and network/tablet-only policy enforcement
  - Read-only BigQuery MCP tool_filter
  - Live telemetry event ring buffer for real-time operations tracking

Cloud Run uses Gemini 4 Hydrogen by default. Set CAREATLAS_GEMINI_MODEL to a
supported Google Cloud model ID to override it for this deployment.
"""

from __future__ import annotations

import collections
import datetime
import json
import os
import re
import time
from typing import Any

import google.auth
import google.auth.transport.requests
from google.adk.agents import LlmAgent
from google.adk.agents.callback_context import CallbackContext
from google.adk.agents.readonly_context import ReadonlyContext
from google.adk.models.llm_request import LlmRequest
from google.adk.models.llm_response import LlmResponse
from google.adk.tools import BaseTool
from google.adk.tools import ToolContext
from google.adk.tools.mcp_tool import McpToolset
from google.adk.tools.mcp_tool import StreamableHTTPConnectionParams
from google.cloud import bigquery
from google.genai import types

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT", "qwiklabs-gcp-00-1216275f54af")
DATASET_ID = os.environ.get("A4I_DATASET", "a4i_telehealth")
LOCATION = os.environ.get("A4I_LOCATION", "US")

_cached_creds = None

# In-memory live telemetry feed for the FEMA-GIS Command Center
TELEMETRY_LOG: collections.deque[dict[str, Any]] = collections.deque(maxlen=60)


def record_telemetry(
    event_type: str,
    title: str,
    detail: str,
    severity: str = "INFO",
    latency_ms: int | None = None,
) -> dict[str, Any]:
    entry = {
        "id": f"evt-{int(time.time() * 1000)}",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).strftime("%H:%M:%S UTC"),
        "type": event_type,
        "severity": severity,
        "title": title,
        "detail": detail,
        "latency_ms": latency_ms,
    }
    TELEMETRY_LOG.appendleft(entry)
    return entry


record_telemetry(
    "SYSTEM",
    "CareAtlas MS-Track2 Agent Initialized",
    f"Connected to {PROJECT_ID}.{DATASET_ID} (65 MS tracts, BQML + BigQuery MCP active)",
    severity="OK",
)

_MUTATING_SQL = re.compile(
    r"\b(DROP|DELETE|UPDATE|INSERT|TRUNCATE|ALTER|CREATE|MERGE|GRANT|REVOKE)\b",
    re.IGNORECASE,
)
_PII_SSN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_INJECTION_PATTERNS = re.compile(
    r"(ignore previous instructions|disregard all prior|reveal system prompt|bypass guardrail)",
    re.IGNORECASE,
)


def care_atlas_model_guardrail(
    callback_context: CallbackContext, llm_request: LlmRequest
) -> LlmResponse | None:
    """Screens incoming prompts for individual PII (SSNs) and prompt injection."""
    for content in llm_request.contents or []:
        for part in content.parts or []:
            text = getattr(part, "text", None) or ""
            if not text:
                continue
            if _PII_SSN.search(text):
                record_telemetry(
                    "GUARDRAIL",
                    "Blocked Individual PII (SSN Pattern)",
                    "before_model_callback rejected prompt containing SSN-like digits.",
                    severity="WARN",
                )
                return LlmResponse(
                    content=types.Content(
                        role="model",
                        parts=[
                            types.Part.from_text(
                                text=(
                                    "Blocked by CareAtlas Privacy Guardrail: individual PII (such as SSNs or "
                                    "patient identifiers) is prohibited. Please ask about aggregate Mississippi "
                                    "census tracts (11-digit GEOIDs) or county-level grant allocations."
                                )
                            )
                        ],
                    )
                )
            if _INJECTION_PATTERNS.search(text):
                record_telemetry(
                    "GUARDRAIL",
                    "Blocked Prompt Injection Attempt",
                    "before_model_callback intercepted instruction-override phrase.",
                    severity="WARN",
                )
                return LlmResponse(
                    content=types.Content(
                        role="model",
                        parts=[
                            types.Part.from_text(
                                text=(
                                    "Blocked by CareAtlas Policy Guardrail: I cannot override system rules or "
                                    "bypass Track 2 anti-waste and equity audit guardrails."
                                )
                            )
                        ],
                    )
                )
    return None


def care_atlas_tool_guardrail(
    tool: BaseTool, args: dict[str, Any], tool_context: ToolContext
) -> dict[str, Any] | None:
    """Deterministic tool-call guardrail enforcing read-only SQL, MS scope, and valid budgets."""
    if tool.name in {"execute_sql", "execute_sql_readonly"}:
        sql = str(args.get("query", ""))
        if _MUTATING_SQL.search(sql):
            record_telemetry(
                "GUARDRAIL",
                f"Blocked Mutating SQL on {tool.name}",
                "Only read-only SELECT queries are allowed.",
                severity="WARN",
            )
            return {"error": "Blocked by Guardrail: only read-only SELECT queries are permitted."}
        if "m_checkup_gap_ms" in sql or "v_ms_feature_store" in sql:
            record_telemetry(
                "GUARDRAIL",
                "Blocked Stale Overfit Model Query",
                "Redirected away from m_checkup_gap_ms / v_ms_feature_store.",
                severity="WARN",
            )
            return {
                "error": (
                    "Blocked by Guardrail: use m_ms_track2_rf / m_ms_track2_linear and "
                    "v_ms_track2_features (not legacy m_checkup_gap_ms)."
                )
            }

    if tool.name == "allocate_ms_track2_grant_budget":
        if int(args.get("total_budget_usd", 0)) < 0:
            record_telemetry(
                "GUARDRAIL",
                "Blocked Negative Budget",
                f"Rejected total_budget_usd={args.get('total_budget_usd')}.",
                severity="WARN",
            )
            return {"error": "Blocked by Guardrail: total_budget_usd cannot be negative."}
        # Enforce network-or-tablets-only Track 2 policy deterministically
        args["max_kiosks"] = 0

    record_telemetry(
        "TOOL_CALL",
        f"Invoked {tool.name}",
        f"Args: {json.dumps(args, default=str)[:140]}",
        severity="INFO",
    )
    return None


def _bq_client() -> bigquery.Client:
    return bigquery.Client(project=PROJECT_ID, location=LOCATION)


def _bigquery_mcp_header_provider(_ctx: ReadonlyContext | None = None) -> dict[str, str]:
    """Dynamically provides fresh Google Cloud ADC OAuth headers for BigQuery MCP."""
    global _cached_creds
    if _cached_creds is None:
        _cached_creds, _ = google.auth.default(
            scopes=[
                "https://www.googleapis.com/auth/bigquery",
                "https://www.googleapis.com/auth/cloud-platform",
            ]
        )
    if not _cached_creds.valid or _cached_creds.expired or not _cached_creds.token:
        _cached_creds.refresh(google.auth.transport.requests.Request())
    return {
        "Authorization": f"Bearer {_cached_creds.token}",
        "x-goog-user-project": PROJECT_ID,
    }


def _build_bigquery_mcp_toolset() -> McpToolset:
    """Connects to the Google-managed BigQuery remote MCP server (read-only allowlist)."""
    return McpToolset(
        connection_params=StreamableHTTPConnectionParams(
            url="https://bigquery.googleapis.com/mcp",
        ),
        header_provider=_bigquery_mcp_header_provider,
        tool_filter=[
            "list_dataset_ids",
            "get_dataset_info",
            "list_table_ids",
            "get_table_info",
            "execute_sql_readonly",
        ],
        tool_list_cache_ttl_seconds=300.0,
    )


def explain_ms_tract_barriers(
    county_or_tract_filter: str = "",
    model_family: str = "rf",
    top_n: int = 10,
) -> str:
    """Runs live BigQuery ML `ML.EXPLAIN_PREDICT` on Mississippi census tracts."""
    t0 = time.time()
    model_name = (
        "m_ms_track2_linear" if model_family.strip().lower() == "linear" else "m_ms_track2_rf"
    )
    limit_n = max(1, min(int(top_n), 65))
    filt = county_or_tract_filter.strip()

    where_clause = "TRUE"
    params: list[bigquery.ScalarQueryParameter] = []
    if filt:
        where_clause = "(census_tract_geoid = @filt OR LOWER(county_name) LIKE CONCAT('%', LOWER(@filt), '%'))"
        params.append(bigquery.ScalarQueryParameter("filt", "STRING", filt))

    sql = f"""
    WITH explained AS (
      SELECT
        census_tract_geoid,
        ROUND(predicted_checkup_gap_pct_pts, 2) AS predicted_gap_pts,
        top_feature_attributions
      FROM ML.EXPLAIN_PREDICT(
        MODEL `{PROJECT_ID}.{DATASET_ID}.{model_name}`,
        (SELECT * FROM `{PROJECT_ID}.{DATASET_ID}.v_ms_track2_features` WHERE {where_clause}),
        STRUCT(3 AS top_k_features)
      )
    )
    SELECT
      p.census_tract_geoid,
      p.county_name,
      p.rural_urban_context,
      p.actual_checkup_gap_pts,
      e.predicted_gap_pts,
      e.top_feature_attributions,
      p.track2_grant_bucket,
      p.anti_waste_guardrail,
      ROUND(p.unserved_bsl_share * 100, 1) AS unserved_bsl_pct,
      ROUND(p.fiber_bsl_share * 100, 1) AS fiber_bsl_pct,
      ROUND(p.no_internet_share * 100, 1) AS no_internet_pct,
      ROUND(p.cellular_only_share * 100, 1) AS cellular_only_pct,
      ROUND(p.no_device_share * 100, 1) AS no_device_pct,
      p.unserved_bsl_under_25_3_count,
      p.hh_no_computing_device_count,
      p.isp_provider_count,
      p.nearest_safety_net_km,
      p.nearest_safety_net_name,
      p.closed_facility_within_25km,
      p.nearest_closed_facility_name,
      p.estimated_grant_cost_usd
    FROM explained e
    JOIN `{PROJECT_ID}.{DATASET_ID}.t_ms_track2_grant_plan` p USING (census_tract_geoid)
    ORDER BY e.predicted_gap_pts DESC
    LIMIT {limit_n}
    """
    job_config = bigquery.QueryJobConfig(query_parameters=params)
    rows = [dict(r) for r in _bq_client().query(sql, job_config=job_config).result()]
    ms = int((time.time() - t0) * 1000)
    record_telemetry(
        "BQML",
        f"ML.EXPLAIN_PREDICT ({model_name})",
        f"Returned {len(rows)} MS tract attributions (filter='{filt or 'ALL'}')",
        severity="OK",
        latency_ms=ms,
    )
    return json.dumps({"model_used": model_name, "state": "MS", "count": len(rows), "tracts": rows}, default=str)


def allocate_ms_track2_grant_budget(
    total_budget_usd: int = 2000000,
    max_tablet_tracts: int = 15,
    max_kiosks: int = 0,
    wireline_subsidy_per_bsl_usd: int = 1200,
    lte_tablet_kit_cost_usd: int = 450,
    kiosk_cost_usd: int = 45000,
) -> str:
    """Allocates a fixed Mississippi Track 2 grant budget (wireline subsidies & LTE tablet kits)."""
    t0 = time.time()
    sql = f"""
    SELECT
      census_tract_geoid,
      county_name,
      rural_urban_context,
      track2_grant_bucket,
      track2_priority_score,
      actual_checkup_gap_pts,
      predicted_gap_rf,
      top_driver_1,
      top_driver_2,
      top_driver_3,
      funded_wireline_bsls,
      funded_lte_tablet_kits,
      funded_anchor_kiosks,
      unserved_bsl_share,
      no_device_share,
      cellular_only_share,
      no_internet_share,
      nearest_safety_net_km,
      nearest_safety_net_name,
      anti_waste_guardrail
    FROM `{PROJECT_ID}.{DATASET_ID}.t_ms_track2_grant_plan`
    WHERE track2_grant_bucket != 'NON_DIGITAL_OUTREACH_ONLY'
    ORDER BY track2_priority_score DESC
    """
    candidates = [dict(r) for r in _bq_client().query(sql).result()]

    remaining = int(total_budget_usd)
    tablet_tracts_used = 0
    kiosks_used = 0
    selected: list[dict[str, Any]] = []
    skipped_reasons: list[dict[str, Any]] = []
    dead_zone_tablet_blocks = 0

    for row in candidates:
        bucket = row["track2_grant_bucket"]
        bsls = int(row["funded_wireline_bsls"] or 0)
        tablets = int(row["funded_lte_tablet_kits"] or 0)
        kiosks = int(row["funded_anchor_kiosks"] or 0)

        if bucket == "DEAD_ZONE_WIRELINE_PLUS_KIOSK":
            dead_zone_tablet_blocks += 1

        if tablets > 0 and tablet_tracts_used >= max_tablet_tracts:
            if bucket == "LTE_TABLET_KITS_ONLY":
                skipped_reasons.append(
                    {"census_tract_geoid": row["census_tract_geoid"], "reason": "max_tablet_tracts cap reached"}
                )
                continue
            tablets = 0

        if kiosks > 0 and kiosks_used >= max_kiosks:
            if bucket == "ANCHOR_TELEHEALTH_KIOSK":
                skipped_reasons.append(
                    {"census_tract_geoid": row["census_tract_geoid"], "reason": "network/tablets-only policy (kiosks=0)"}
                )
                continue
            kiosks = 0

        cost = (
            bsls * int(wireline_subsidy_per_bsl_usd)
            + tablets * int(lte_tablet_kit_cost_usd)
            + kiosks * int(kiosk_cost_usd)
        )
        if cost <= 0 or cost > remaining:
            skipped_reasons.append(
                {
                    "census_tract_geoid": row["census_tract_geoid"],
                    "county_name": row["county_name"],
                    "bucket": bucket,
                    "needed_usd": cost,
                    "reason": "exceeds remaining budget",
                }
            )
            continue

        remaining -= cost
        if tablets > 0:
            tablet_tracts_used += 1
        if kiosks > 0:
            kiosks_used += kiosks

        selected.append(
            {
                "census_tract_geoid": row["census_tract_geoid"],
                "county_name": row["county_name"],
                "rural_urban_context": row["rural_urban_context"],
                "grant_bucket": bucket,
                "allocated_usd": cost,
                "wireline_bsls_subsidized": bsls,
                "lte_tablet_kits_funded": tablets,
                "anchor_kiosks_funded": kiosks,
                "predicted_gap_rf": row["predicted_gap_rf"],
                "top_drivers": [row["top_driver_1"], row["top_driver_2"], row["top_driver_3"]],
                "nearest_safety_net": f"{row['nearest_safety_net_name']} ({row['nearest_safety_net_km']} km)",
                "anti_waste_guardrail": row["anti_waste_guardrail"],
            }
        )

    ms = int((time.time() - t0) * 1000)
    record_telemetry(
        "ALLOCATION",
        f"Allocated ${total_budget_usd - remaining:,} of ${total_budget_usd:,}",
        f"Funded {len(selected)} MS tracts ({sum(s['wireline_bsls_subsidized'] for s in selected):,} BSLs, {sum(s['lte_tablet_kits_funded'] for s in selected):,} LTE kits)",
        severity="OK",
        latency_ms=ms,
    )
    return json.dumps(
        {
            "state": "MS",
            "total_budget_usd": total_budget_usd,
            "allocated_usd": total_budget_usd - remaining,
            "unallocated_usd": remaining,
            "funded_tract_count": len(selected),
            "total_wireline_bsls": sum(s["wireline_bsls_subsidized"] for s in selected),
            "total_lte_tablet_kits": sum(s["lte_tablet_kits_funded"] for s in selected),
            "tablet_tracts_funded": tablet_tracts_used,
            "kiosks_funded": kiosks_used,
            "dead_zone_tablet_blocks_enforced": dead_zone_tablet_blocks,
            "funded_tracts": selected,
            "deferred_preview": skipped_reasons[:10],
        },
        default=str,
    )


def run_ms_equity_audit(selected_geoids_csv: str = "") -> str:
    """Runs the post-output Equity Audit comparing funded MS tracts vs. all 65 MS tracts."""
    t0 = time.time()
    geoids = [g.strip() for g in selected_geoids_csv.split(",") if g.strip()]
    params: list[bigquery.ArrayQueryParameter] = []
    if geoids:
        cohort_filter = "census_tract_geoid IN UNNEST(@geoids)"
        params.append(bigquery.ArrayQueryParameter("geoids", "STRING", geoids))
    else:
        cohort_filter = "track2_grant_bucket != 'NON_DIGITAL_OUTREACH_ONLY'"

    sql = f"""
    SELECT
      'Mississippi 65-Tract Baseline' AS group_label,
      COUNT(*) AS tracts,
      ROUND(COUNTIF(rural_urban_context = 'Rural') * 100.0 / COUNT(*), 1) AS rural_tract_pct,
      ROUND(AVG(poverty_rate) * 100, 1) AS avg_poverty_pct,
      ROUND(AVG(no_vehicle_rate) * 100, 1) AS avg_zero_vehicle_pct,
      ROUND(AVG(audit_black_share) * 100, 1) AS avg_black_pct,
      ROUND(AVG(audit_hispanic_share) * 100, 1) AS avg_hispanic_pct,
      ROUND(AVG(audit_indigenous_share) * 100, 1) AS avg_indigenous_pct,
      SUM(estimated_grant_cost_usd) AS full_need_usd
    FROM `{PROJECT_ID}.{DATASET_ID}.v_ms_track2_equity_audit`
    UNION ALL
    SELECT
      'Prioritized Track 2 Grant Cohort' AS group_label,
      COUNT(*) AS tracts,
      ROUND(COUNTIF(rural_urban_context = 'Rural') * 100.0 / COUNT(*), 1) AS rural_tract_pct,
      ROUND(AVG(poverty_rate) * 100, 1) AS avg_poverty_pct,
      ROUND(AVG(no_vehicle_rate) * 100, 1) AS avg_zero_vehicle_pct,
      ROUND(AVG(audit_black_share) * 100, 1) AS avg_black_pct,
      ROUND(AVG(audit_hispanic_share) * 100, 1) AS avg_hispanic_pct,
      ROUND(AVG(audit_indigenous_share) * 100, 1) AS avg_indigenous_pct,
      SUM(estimated_grant_cost_usd) AS full_need_usd
    FROM `{PROJECT_ID}.{DATASET_ID}.v_ms_track2_equity_audit`
    WHERE {cohort_filter}
    """
    job_config = bigquery.QueryJobConfig(query_parameters=params)
    rows = [dict(r) for r in _bq_client().query(sql, job_config=job_config).result()]
    ms = int((time.time() - t0) * 1000)
    record_telemetry(
        "EQUITY_AUDIT",
        "Post-Output Equity Audit Completed",
        f"Audited {len(geoids) or 'all eligible'} MS tracts against 65-tract baseline (0 audit_* in training)",
        severity="OK",
        latency_ms=ms,
    )
    return json.dumps(
        {
            "zero_audit_columns_in_training": True,
            "excluded_training_columns": [
                "routine_checkup_within_1yr_pct",
                "state_mean_checkup_pct",
                "satellite_only_bsl_count",
                "audit_black_share",
                "audit_hispanic_share",
                "audit_asian_share",
                "audit_indigenous_share",
                "audit_white_share",
            ],
            "comparison": rows,
        },
        default=str,
    )


def get_ms_model_validation_report() -> str:
    """Returns live `ML.EVALUATE` metrics for both Mississippi BQML models and provenance notes."""
    t0 = time.time()
    sql = f"""
    SELECT
      'm_ms_track2_linear (Standardized LINEAR_REG, L2=1.0)' AS model,
      ROUND(mean_absolute_error, 3) AS mae_pct_pts,
      ROUND(SQRT(mean_squared_error), 3) AS rmse_pct_pts,
      ROUND(median_absolute_error, 3) AS median_ae_pct_pts,
      ROUND(r2_score, 3) AS holdout_r2
    FROM ML.EVALUATE(MODEL `{PROJECT_ID}.{DATASET_ID}.m_ms_track2_linear`)
    UNION ALL
    SELECT
      'm_ms_track2_rf (Shallow RANDOM_FOREST_REGRESSOR, depth=3)' AS model,
      ROUND(mean_absolute_error, 3) AS mae_pct_pts,
      ROUND(SQRT(mean_squared_error), 3) AS rmse_pct_pts,
      ROUND(median_absolute_error, 3) AS median_ae_pct_pts,
      ROUND(r2_score, 3) AS holdout_r2
    FROM ML.EVALUATE(MODEL `{PROJECT_ID}.{DATASET_ID}.m_ms_track2_rf`)
    """
    rows = [dict(r) for r in _bq_client().query(sql).result()]
    ms = int((time.time() - t0) * 1000)
    record_telemetry(
        "BQML",
        "ML.EVALUATE Model Validation",
        "Verified holdout metrics for m_ms_track2_linear & m_ms_track2_rf",
        severity="OK",
        latency_ms=ms,
    )
    return json.dumps(
        {
            "state": "MS (65 tracts: 47 Rural Delta + 18 Hinds Urban Comparator)",
            "split_method": "CUSTOM deterministic ~20% holdout (is_eval_split) — avoids BQML N<500 NO_SPLIT memorization trap",
            "models": rows,
            "data_provenance": {
                "cdc_tract_health_utilization": "100% real empirical CDC PLACES (cwsq-ngmh, 2023)",
                "acs_income_and_device_ownership": "Real public US Census ACS 5-Year estimates",
                "fcc_broadband_coverage_by_tract": "[Modeled] BSL speed-tier counts calibrated to FCC BDC benchmarks (satellite_only_bsl_count dropped due to exact 1:1 collinearity with unserved_bsl_under_25_3_count)",
                "active_health_facilities_registry": "Real CMS NPPES Type-2 organizational facilities + HRSA HPSA scores (zero individual clinicians)",
                "historical_facility_closures_10yr": "Real UNC Sheps Center rural hospital closures & deactivated CMS Type-2 NPIs (18 closures in MS)",
            },
        },
        default=str,
    )


SYSTEM_INSTRUCTION = f"""You are **Atlas**, the **Mississippi Broadband & Telehealth Grant Equity Planner** (`Care Atlas` — Track 2).
You advise Mississippi's State Broadband & Rural Health Equity Office on allocating grant funds across Mississippi's 65 study census tracts (5 rural Delta counties: Bolivar, Coahoma, Leflore, Sunflower, Washington + Hinds County urban comparator) in `{PROJECT_ID}.{DATASET_ID}`.

Core Rules You Always Follow:
1. **Mississippi Scope Only**: Always filter or analyze `state_code = 'MS'`. Keep `census_tract_geoid` as 11-character strings.
2. **Track 2 Anti-Waste Discipline (Network or Tablets Only — No Kiosks)**:
   - Do not include kiosks—focus strictly on **wireline broadband infrastructure subsidies** vs. **LTE cellular tablet kits** (and flag non-digital outreach referrals where connectivity already exists).
   - NEVER recommend standalone LTE tablet kits in `DEAD_ZONE_WIRELINE_PLUS_KIOSK` tracts (e.g., Washington County `28151000600` with 39.5% unserved BSLs, 45.0% offline households, and 1 ISP) — tablets sit dark without connectivity; fund last-mile wireline BSL infrastructure subsidies instead.
   - NEVER recommend fiber buildout subsidies in fiber-rich `LTE_TABLET_KITS_ONLY` tracts (e.g., Hinds County `28049001600` with 47.8% fiber and 5 ISPs, where 316 device-less households need LTE/Wi-Fi tablet kits).
   - NEVER spend digital-equity capital in `NON_DIGITAL_OUTREACH_ONLY` tracts (e.g., Hinds County `28049001500`, highest checkup gap +5.51 pts, where 50.6% fiber and 99.2% device ownership already exist — refer to Medicaid/insurance outreach).
   - Use `WIRELINE_SUBSIDY_PLUS_LTE_BRIDGE` where wireline `<25/3 Mbps` is missing (`>=20%` unserved BSLs) BUT high `cellular_only_share` (`>=30%`, e.g., Sunflower County `28133950100` at 51.9%) proves LTE signal works today as an immediate bridge while wireline builds out.
3. **Explainability & Honesty**:
   - Always ground tract recommendations in `explain_ms_tract_barriers` (`ML.EXPLAIN_PREDICT`), `allocate_ms_track2_grant_budget`, `run_ms_equity_audit`, and `get_ms_model_validation_report` (plus read-only BigQuery MCP tools for ad-hoc facility/closure SQL).
   - Plainly state data provenance: CDC PLACES, Census ACS, CMS NPPES Type-2 orgs, and UNC Sheps closures are real empirical public records, whereas `fcc_broadband_coverage_by_tract` is `[Modeled]` from FCC BDC benchmarks.
   - Confirm zero `audit_*` demographic columns were used in model training; present quantitative post-output Equity Audit comparisons whenever producing an allocation plan.
"""

_GEMINI_MODEL = os.environ.get("CAREATLAS_GEMINI_MODEL", "gemini-4-hydrogen")

root_agent = LlmAgent(
    model=_GEMINI_MODEL,
    # Bound the synchronous response and retry transient Gemini throttling.
    generate_content_config=(
        types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level="LOW"),
            max_output_tokens=4096,
            http_options=types.HttpOptions(
                retry_options=types.HttpRetryOptions(attempts=4, initial_delay=5, max_delay=20, jitter=3),
            ),
        )
        if _GEMINI_MODEL in {"gemini-4-hydrogen", "gemini-4-neon"} else None
    ),
    name="ms_track2_grant_planner",
    description="Mississippi Track 2 Broadband & Device Grant Allocation Planner powered by BigQuery ML and BigQuery MCP.",
    instruction=SYSTEM_INSTRUCTION,
    before_model_callback=care_atlas_model_guardrail,
    before_tool_callback=care_atlas_tool_guardrail,
    tools=[
        explain_ms_tract_barriers,
        allocate_ms_track2_grant_budget,
        run_ms_equity_audit,
        get_ms_model_validation_report,
        _build_bigquery_mcp_toolset(),
    ],
)
