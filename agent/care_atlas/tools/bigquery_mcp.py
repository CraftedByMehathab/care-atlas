"""Read observed tract evidence from Google's managed BigQuery MCP server."""

import logging
import re

import google.auth
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import AuthorizedSession
from requests.exceptions import RequestException

from ..config import Settings

_LOGGER = logging.getLogger(__name__)
_ENDPOINT = "https://bigquery.googleapis.com/mcp"


def lookup_observed_checkups(settings: Settings, geoid: str) -> dict:
    """Read one Mississippi tract by its 11-character GEOID string.

    CDC PLACES rates are returned in percent and the gap in percentage points.
    The call starts a bounded read-only BigQuery job and does not retry it.
    Missing rows and null measurements stay unavailable.
    """
    # The MCP query tool accepts SQL text. Keep the SQL fixed and limit the
    # only user input to a Mississippi GEOID containing ASCII digits.
    if not re.fullmatch(r"28[0-9]{9}", geoid):
        return {"status": "invalid_geoid", "reason": "Use an 11-digit Mississippi tract GEOID."}

    table = f"{settings.project_id}.{settings.dataset_id}.cdc_tract_health_utilization"
    query = f"""
        SELECT county_name, measurement_year,
               100 * routine_checkup_within_1yr_pct AS routine_checkup_pct,
               100 * state_mean_checkup_pct AS state_mean_checkup_pct,
               checkup_gap_pct_pts
        FROM `{table}`
        WHERE census_tract_geoid = '{geoid}' AND state_code = 'MS'
        LIMIT 2
    """
    source = {"dataset": "CDC PLACES cwsq-ngmh", "bigquery_table": table}
    try:
        result = _run_readonly_query(settings.project_id, query)
        if result.get("jobComplete") is False:
            return {"status": "unavailable", "reason": "The BigQuery evidence lookup timed out."}
        if result.get("jobComplete") is not True or result.get("errors"):
            raise ValueError("BigQuery did not return a completed result.")

        rows = result.get("rows", [])
        if not rows:
            return {"status": "not_found", "geoid": geoid, "source": source}
        if len(rows) != 1:
            return {"status": "unavailable", "reason": "The source contains duplicate tract rows."}

        county, year, rate, baseline, gap = (field["v"] for field in rows[0]["f"])
        return {
            "status": "ok",
            "geoid": geoid,
            "county_name": county,
            "measurement_year": int(year) if year is not None else None,
            "routine_checkup_pct": float(rate) if rate is not None else None,
            "state_mean_checkup_pct": float(baseline) if baseline is not None else None,
            "checkup_gap_pct_pts": float(gap) if gap is not None else None,
            "source": source,
        }
    except (GoogleAuthError, RequestException, KeyError, TypeError, ValueError) as error:
        _LOGGER.warning("BigQuery MCP evidence lookup failed (%s)", type(error).__name__)
        return {"status": "unavailable", "reason": "BigQuery MCP evidence lookup failed."}


def _run_readonly_query(project_id: str, query: str) -> dict:
    credentials, _ = google.auth.default(
        scopes=["https://www.googleapis.com/auth/cloud-platform"],
        quota_project_id=project_id,
    )
    with AuthorizedSession(credentials, max_refresh_attempts=0, refresh_timeout=10) as session:
        response = session.post(
            _ENDPOINT,
            headers={
                "Accept": "application/json, text/event-stream",
                "Mcp-Protocol-Version": "2025-03-26",
                "Mcp-Method": "tools/call",
            },
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "method": "tools/call",
                "params": {
                    "name": "execute_sql_readonly",
                    "arguments": {
                        "projectId": project_id,
                        "query": query,
                        "timeoutMs": 5000,
                        "jobTimeoutMs": "10000",
                    },
                },
            },
            timeout=15,
            allow_redirects=False,
        )
        response.raise_for_status()
        result = response.json()["result"]
        if not isinstance(result, dict) or result.get("isError"):
            raise ValueError("BigQuery rejected the MCP query.")
        data = result.get("structuredContent")
        if not isinstance(data, dict):
            raise ValueError("BigQuery did not return structured query results.")
        return data
