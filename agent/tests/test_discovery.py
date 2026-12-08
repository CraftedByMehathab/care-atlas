"""Verify Discovery's bounded BigQuery inputs and the separation of audit data."""

from dataclasses import replace
from unittest.mock import Mock

import pytest

from care_atlas.config import Settings
from care_atlas.tools.bigquery import EvidenceQueries


@pytest.fixture
def evidence():
    """Configure a query adapter with a synthetic project and no credentials."""
    return EvidenceQueries(Settings("demo-project", "global", "gemini-4-hydrogen", "a4i_telehealth"))


def test_discovery_parameterizes_tract_and_keeps_audit_fields_out(evidence, monkeypatch):
    """Bind the exact tract as data and preserve a signed materialized driver."""
    row = {"geoid": "28011950100", "top_driver_1": "no_device_share", "attribution_1": -0.4,
           "top_driver_2": None, "attribution_2": None, "top_driver_3": None, "attribution_3": None}
    read = Mock(return_value=([row], "job"))
    monkeypatch.setattr(evidence, "_select", read)
    result = evidence.discover("28011950100", "28011", "request")
    sql, parameters, request = read.call_args.args
    assert "@geoid" in sql and "28011950100" not in sql
    assert "audit_" not in sql and parameters[0].value == "28011950100" and request == "request"
    assert result["rows"][0]["drivers"] == [{"feature": "no_device_share", "signed_contribution_pp": -0.4}]


def test_invalid_scope_and_unconfigured_model_start_no_query(evidence, monkeypatch):
    """Fail early on unsupported geography and an absent approved model setting."""
    read = Mock()
    monkeypatch.setattr(evidence, "_select", read)
    with pytest.raises(ValueError, match="11-digit"):
        evidence.discover("29011950100", "", "request")
    with pytest.raises(ValueError, match="do not match"):
        evidence.discover("28011950100", "28027", "request")
    assert evidence.explain("28011950100", "request")["status"] == "unavailable"
    assert evidence.audit([], "request")["status"] == "unavailable"
    read.assert_not_called()


def test_live_explanation_excludes_target_and_demographics(evidence, monkeypatch):
    """Send only the verified predictor projection to EXPLAIN_PREDICT."""
    adapter = EvidenceQueries(replace(evidence.settings, explain_model_id="m_ms_track2_rf"))
    read = Mock(return_value=([{"geoid": "28011950100", "predicted_gap_pp": -1.4}], "job"))
    monkeypatch.setattr(adapter, "_select", read)
    assert adapter.explain("28011950100", "request")["status"] == "ok"
    sql = read.call_args.args[0]
    select = sql.split("(SELECT f.census_tract_geoid,", 1)[1].split("FROM", 1)[0]
    assert "rural_urban_context" in select
    for field in ("routine_checkup_within_1yr_pct", "state_mean_checkup_pct", "checkup_gap_pct_pts", "audit_"):
        assert field not in select
