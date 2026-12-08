"""Cloud Run FastAPI entrypoint serving the FEMA-GIS Command Center UI, live GIS/BQML APIs, and ADK Dev UI."""

from __future__ import annotations

import json
import os
import time
from typing import Any

import uvicorn
from fastapi import FastAPI
from fastapi import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from google.adk.cli.fast_api import get_fast_api_app
from google.adk.runners import InMemoryRunner
from google.cloud import bigquery
from google.genai import types
from pydantic import BaseModel

os.environ.setdefault("GOOGLE_GENAI_USE_VERTEXAI", "TRUE")
os.environ.setdefault("GOOGLE_CLOUD_PROJECT", "qwiklabs-gcp-00-1216275f54af")
os.environ.setdefault("GOOGLE_CLOUD_LOCATION", "global")
os.environ.setdefault("A4I_DATASET", "a4i_telehealth")
os.environ.setdefault("A4I_LOCATION", "US")

from ms_grant_planner.agent import DATASET_ID
from ms_grant_planner.agent import LOCATION
from ms_grant_planner.agent import PROJECT_ID
from ms_grant_planner.agent import TELEMETRY_LOG
from ms_grant_planner.agent import allocate_ms_track2_grant_budget
from ms_grant_planner.agent import get_ms_model_validation_report
from ms_grant_planner.agent import record_telemetry
from ms_grant_planner.agent import root_agent
from ms_grant_planner.agent import run_ms_equity_audit

AGENT_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_INDEX = os.path.join(AGENT_DIR, "static", "index.html")

app = FastAPI(title="CareAtlas MS-Track2 GIS Command Center")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount local static assets (bundled Leaflet CSS/JS) so GIS map works with zero CDN dependency
app.mount("/static", StaticFiles(directory=os.path.join(AGENT_DIR, "static")), name="static")

# Mount full ADK Web UI & REST API under /adk so both the GIS Command Center (/)
# and the standard ADK Dev UI (/adk/dev-ui/) remain live on Cloud Run.
adk_app = get_fast_api_app(agents_dir=AGENT_DIR, allow_origins=["*"], web=True)
app.mount("/adk", adk_app)

# Shared runner for the embedded GIS Command Center chatbot
_chat_runner = InMemoryRunner(agent=root_agent, app_name="ms_grant_planner")
_active_sessions: set[str] = set()

# Lightweight 5-minute cache for static Mississippi GeoJSON geometry
_GIS_CACHE: dict[str, Any] = {"ts": 0.0, "data": None}
_MODEL_CACHE: dict[str, Any] = {"ts": 0.0, "data": None}


def _bq() -> bigquery.Client:
    return bigquery.Client(project=PROJECT_ID, location=LOCATION)


@app.get("/")
async def serve_gis_dashboard() -> FileResponse:
    return FileResponse(STATIC_INDEX, media_type="text/html")


@app.get("/healthz")
async def healthz() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": os.environ.get("K_SERVICE", "care-atlas-ms-track2"),
        "revision": os.environ.get("K_REVISION", "local"),
        "agent": "ms_grant_planner",
        "state": "MS",
        "track": 2,
    }


@app.get("/api/gis/map-data")
async def get_gis_map_data() -> JSONResponse:
    """Returns real Mississippi tract GeoJSON polygons + 90 active facilities + 18 closures."""
    now = time.time()
    if _GIS_CACHE["data"] is not None and (now - _GIS_CACHE["ts"]) < 300:
        return JSONResponse(_GIS_CACHE["data"])

    t0 = time.time()
    client = _bq()

    tract_sql = f"""
    SELECT
      p.census_tract_geoid,
      p.county_name,
      p.rural_urban_context,
      p.actual_checkup_gap_pts,
      p.predicted_gap_rf,
      p.predicted_gap_linear,
      p.track2_priority_score,
      p.top_driver_1,
      p.attribution_1,
      p.top_driver_2,
      p.attribution_2,
      p.top_driver_3,
      p.attribution_3,
      ROUND(p.unserved_bsl_share * 100, 1) AS unserved_bsl_pct,
      ROUND(p.fiber_bsl_share * 100, 1) AS fiber_bsl_pct,
      ROUND(p.no_internet_share * 100, 1) AS no_internet_pct,
      ROUND(p.cellular_only_share * 100, 1) AS cellular_only_pct,
      ROUND(p.no_device_share * 100, 1) AS no_device_pct,
      ROUND(p.poverty_rate * 100, 1) AS poverty_pct,
      ROUND(p.no_vehicle_rate * 100, 1) AS no_vehicle_pct,
      ROUND(p.uninsured_adults_pct * 100, 1) AS uninsured_pct,
      ROUND(p.diabetes_pct * 100, 1) AS diabetes_pct,
      p.total_population,
      p.total_households,
      p.unserved_bsl_under_25_3_count,
      p.hh_no_computing_device_count,
      p.isp_provider_count,
      p.nearest_safety_net_km,
      p.nearest_safety_net_name,
      p.nearest_closure_km,
      p.closed_facility_within_25km,
      p.nearest_closed_facility_name,
      p.track2_grant_bucket,
      p.funded_wireline_bsls,
      p.funded_lte_tablet_kits,
      p.estimated_grant_cost_usd,
      p.anti_waste_guardrail,
      a.latitude,
      a.longitude,
      ST_ASGEOJSON(ST_SIMPLIFY(a.tract_geom, 150)) AS geojson_geom
    FROM `{PROJECT_ID}.{DATASET_ID}.t_ms_track2_grant_plan` p
    JOIN `{PROJECT_ID}.{DATASET_ID}.acs_income_and_device_ownership` a
      USING (census_tract_geoid)
    WHERE a.state_code = 'MS'
    ORDER BY p.track2_priority_score DESC
    """
    tract_features = []
    for r in client.query(tract_sql).result():
        row = dict(r)
        geom_str = row.pop("geojson_geom", None)
        if not geom_str:
            continue
        tract_features.append(
            {
                "type": "Feature",
                "geometry": json.loads(geom_str),
                "properties": row,
            }
        )

    fac_sql = f"""
    SELECT
      facility_npi,
      facility_name,
      facility_type,
      county_name,
      city,
      is_statutory_safety_net_clinic,
      hpsa_primary_care_score,
      ST_Y(facility_geom) AS lat,
      ST_X(facility_geom) AS lon
    FROM `{PROJECT_ID}.{DATASET_ID}.active_health_facilities_registry`
    WHERE state_code = 'MS'
    """
    facilities = [dict(r) for r in client.query(fac_sql).result()]

    closure_sql = f"""
    SELECT
      closure_event_id,
      facility_name,
      prior_facility_type,
      county_name,
      city,
      closure_year,
      closure_reason_or_status,
      ST_Y(closure_geom) AS lat,
      ST_X(closure_geom) AS lon
    FROM `{PROJECT_ID}.{DATASET_ID}.historical_facility_closures_10yr`
    WHERE state_code = 'MS'
    ORDER BY closure_year DESC
    """
    closures = [dict(r) for r in client.query(closure_sql).result()]

    payload = {
        "state": "MS",
        "tracts": {"type": "FeatureCollection", "features": tract_features},
        "facilities": facilities,
        "closures": closures,
    }
    _GIS_CACHE["ts"] = now
    _GIS_CACHE["data"] = payload
    record_telemetry(
        "GIS_SYNC",
        "Loaded Mississippi GIS Layers from BigQuery",
        f"{len(tract_features)} tract polygons, {len(facilities)} active clinics, {len(closures)} 10-yr closures",
        severity="OK",
        latency_ms=int((time.time() - t0) * 1000),
    )
    return JSONResponse(payload)


@app.get("/api/gis/allocate")
async def api_allocate(
    budget_usd: int = 2000000,
    max_tablet_tracts: int = 15,
) -> JSONResponse:
    """Runs deterministic MS Track 2 budget allocation + post-output Equity Audit."""
    if budget_usd < 0:
        raise HTTPException(status_code=422, detail="budget_usd cannot be negative")
    alloc = json.loads(
        allocate_ms_track2_grant_budget(
            total_budget_usd=budget_usd,
            max_tablet_tracts=max_tablet_tracts,
            max_kiosks=0,
        )
    )
    geoids = ",".join(t["census_tract_geoid"] for t in alloc["funded_tracts"])
    audit = json.loads(run_ms_equity_audit(selected_geoids_csv=geoids)) if geoids else {
        "zero_audit_columns_in_training": True,
        "comparison": [],
        "unavailable_reason": "No tracts funded at current budget.",
    }
    return JSONResponse({"allocation": alloc, "equity_audit": audit})


@app.get("/api/gis/model-report")
async def api_model_report() -> JSONResponse:
    now = time.time()
    if _MODEL_CACHE["data"] is not None and (now - _MODEL_CACHE["ts"]) < 300:
        return JSONResponse(_MODEL_CACHE["data"])
    data = json.loads(get_ms_model_validation_report())
    _MODEL_CACHE["ts"] = now
    _MODEL_CACHE["data"] = data
    return JSONResponse(data)


@app.get("/api/gis/telemetry")
async def api_telemetry() -> JSONResponse:
    return JSONResponse(
        {
            "service": os.environ.get("K_SERVICE", "care-atlas-ms-track2"),
            "revision": os.environ.get("K_REVISION", "local"),
            "active_sessions": len(_active_sessions),
            "guardrails_active": [
                "before_model_callback (PII/SSN + Prompt Injection)",
                "before_tool_callback (Read-Only SQL + Stale Model Block + Budget Validation)",
                "BigQuery MCP Read-Only Allowlist",
                "Zero audit_* Training Columns",
            ],
            "events": list(TELEMETRY_LOG),
        }
    )


class ChatRequest(BaseModel):
    message: str
    session_id: str = "gis-planner-1"
    selected_geoid: str | None = None
    budget_usd: int | None = None


@app.post("/api/gis/chat")
async def api_chat(req: ChatRequest) -> JSONResponse:
    """Sends a contextual message to the live ADK ms_grant_planner agent."""
    t0 = time.time()
    user_id = "ms-planner"
    sid = (req.session_id or "gis-planner-1").strip()
    if sid not in _active_sessions:
        await _chat_runner.session_service.create_session(
            app_name="ms_grant_planner", user_id=user_id, session_id=sid
        )
        _active_sessions.add(sid)

    ctx_bits = []
    if req.selected_geoid:
        ctx_bits.append(f"Selected MS Tract GEOID: {req.selected_geoid}")
    if req.budget_usd is not None:
        ctx_bits.append(f"Current Workspace Budget: ${req.budget_usd:,}")
    prefix = f"[GIS Workspace Context: {'; '.join(ctx_bits)}]\n" if ctx_bits else ""

    msg = types.Content(role="user", parts=[types.Part.from_text(text=prefix + req.message)])
    reply_chunks: list[str] = []
    tools_called: list[str] = []

    async for event in _chat_runner.run_async(
        user_id=user_id, session_id=sid, new_message=msg
    ):
        if event.content and event.content.parts:
            for part in event.content.parts:
                if getattr(part, "function_call", None):
                    tools_called.append(part.function_call.name)
                if event.is_final_response() and getattr(part, "text", None):
                    reply_chunks.append(part.text)

    reply_text = "\n".join(reply_chunks).strip() or "No response generated."
    ms = int((time.time() - t0) * 1000)
    record_telemetry(
        "AGENT_CHAT",
        "Atlas Responded",
        f"Tools: {', '.join(tools_called) if tools_called else 'direct synthesis'}",
        severity="OK",
        latency_ms=ms,
    )
    return JSONResponse(
        {
            "reply": reply_text,
            "tools_called": tools_called,
            "latency_ms": ms,
            "session_id": sid,
        }
    )


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "8080")))
