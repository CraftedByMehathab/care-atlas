"""Tests for deterministic decisions, artifact isolation and report lineage."""

from dataclasses import replace

import pytest

from care_atlas.artifacts import ArtifactStore, session_scope
from care_atlas.config import Settings
from care_atlas.operator import approve_proposal
from care_atlas.planning import allocate, budget_to_cents, demo_scorecard
from care_atlas.reporting import render_proposal


@pytest.fixture
def settings(tmp_path):
    """Use local storage in an isolated directory for each test."""
    return Settings("demo-project", "global", "gemini-4-hydrogen", "a4i_telehealth", local_directory=str(tmp_path))


def tract(geoid="28011950100"):
    """Create equal-priority synthetic evidence with a 500-kit upper bound."""
    return {"geoid": geoid, "county_name": "Bolivar County", "total_bsl_locations": 100,
            "unserved_bsl_under_25_3_count": 80, "total_households": 600, "hh_cellular_data_only_count": 550,
            "hh_no_computing_device_count": 500, "hh_no_internet_access_count": 40,
            "observed_gap_pp": -2.09, "predicted_gap_pp": 4.0,
            "drivers": [{"feature": "no_device_share", "signed_contribution_pp": 2.5}]}


def test_budget_change_is_deterministic_and_tablet_upper_bound_stays_conditional():
    """Check input-order independence, cents conservation and conditional quantities."""
    first, second = tract(), tract("28011950200")
    for budget in ("2000000", "1400000", "2500", "0"):
        cents = budget_to_cents(budget)
        run = allocate([first, second], cents)
        assert allocate([second, first], cents) == run
        assert run["proposed_cents"] + run["remaining_cents"] == cents
        assert sum(row["cost_cents"] for row in run["rows"]) == run["proposed_cents"]
        tablets = [row for row in run["rows"] if row["intervention"] == "tablet_kit"]
        assert all(row["status"] == "conditional" and row["candidate_units"] == 500
                   and row["funded_units"] == 0 for row in tablets)
        assert all(row["potential_households"] is None for row in run["rows"])


@pytest.mark.parametrize("invalid", ["NaN", "Infinity", "-1", "12.345", "100000001"])
def test_invalid_money(invalid):
    """Reject budgets that cannot be represented under the application limits."""
    with pytest.raises(ValueError):
        budget_to_cents(invalid)


def test_duplicate_and_offline_tracts():
    """Reject duplicate tracts and require connectivity for any tablet candidate."""
    with pytest.raises(ValueError, match="unique"):
        allocate([tract(), tract()], 0)
    offline = {**tract(), "hh_no_internet_access_count": 600}
    tablet = allocate([offline], 0)["rows"][0]
    assert tablet["status"] == "ineligible"


def test_artifact_scope_integrity_and_replay(settings):
    """An identical write keeps its URI and a different session cannot read it."""
    writer = ArtifactStore(settings)
    reader = ArtifactStore(replace(settings))
    scope = session_scope("planner", "session")
    item = writer.save_json(scope, "note", {"test": 17})
    assert writer.save_json(scope, "note", {"test": 17}) == item
    assert reader.get_json(scope, item["uri"], "note") == {"test": 17}
    with pytest.raises(FileNotFoundError):
        reader.get(session_scope("planner", "other"), item["uri"])
    with pytest.raises(ValueError, match="URI"):
        reader.get(scope, "gs://arbitrary/path")
    with pytest.raises(ValueError, match="approval"):
        reader.get_json(scope, item["uri"], "approval")


def test_pdf_csv_and_explicit_approval(settings):
    """Connect report bytes, evidence references, explicit approval and evaluation."""
    store = ArtifactStore(settings)
    scope = session_scope("planner", "one")
    evidence = {"rows": [tract()], "sources": ["demo.data.cdc_tract_health_utilization"]}
    discovery = store.save_json(scope, "discovery", evidence)
    run = {**allocate(evidence["rows"], 250_000), "discovery_uri": discovery["uri"]}
    allocation = store.save_json(scope, "allocation", run)
    draft, pdf, csv = render_proposal(run, evidence, allocation["uri"])
    assert pdf.startswith(b"%PDF") and discovery["uri"].encode() in csv
    assert b"250000" in csv and b"no_device_share (+2.5 pp)" in csv
    proposal = store.save_json(scope, "proposal", draft)
    with pytest.raises(ValueError, match="approval"):
        store.get_json(scope, proposal["uri"], "approval")
    approval_uri = approve_proposal(store, scope, proposal["uri"])["uri"]
    approval = store.get_json(scope, approval_uri, "approval")
    assert approval["allocation_uri"] == allocation["uri"]
    metrics = demo_scorecard(approval)
    assert metrics["data_mode"] == "simulated" and metrics["metrics"][0]["variance_pp"] == -20
    assert metrics["metrics"][1]["status"] == "pending"
