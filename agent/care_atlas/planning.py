"""Apply Track 2 budget and evaluation rules independently of Gemini wording.

Allocation consumes validated Discovery rows and emits facts for the equity
audit and report. Evaluation computes the labeled demonstration from approval.
"""

import math
from decimal import Decimal, InvalidOperation

RULE_VERSION = "track2-v1"
COST_VERSION = "demo-unit-costs-v1"
WIRELINE_CENTS = 250_000
TABLET_CENTS = 50_000


def budget_to_cents(budget_usd: str) -> int:
    """Accept USD as a decimal string with no floating-point rounding.

    Args:
        budget_usd: A nonnegative USD amount with at most two decimal places.

    Returns:
        Integer USD cents.

    Raises:
        ValueError: The amount is malformed or outside the supported range.
    """
    try:
        value = Decimal(budget_usd)
        if value.is_finite() and 0 <= value <= 100_000_000 and value * 100 == int(value * 100):
            return int(value * 100)
    except (InvalidOperation, ValueError):
        pass
    raise ValueError("Use a USD budget between 0 and 100000000 with up to two decimal places.")


def _candidate(row: dict, intervention: str, units: int, status: str, reason: str) -> dict:
    return {"geoid": row["geoid"], "county_name": row["county_name"], "intervention": intervention,
            "candidate_units": units, "funded_units": 0, "status": status, "reason_codes": [reason],
            "cost_cents": 0, "unit_cost_cents": WIRELINE_CENTS if intervention == "wireline_subsidy" else TABLET_CENTS,
            "unit": "broadband_serviceable_location" if intervention == "wireline_subsidy" else "tablet_kit",
            "potential_households": None}


def allocate(rows: list[dict], budget_cents: int) -> dict:
    """Fund wireline units against a hard USD cap with stable priority and GEOID ties.

    Unit prices are demo assumptions. Modeled BSLs never become household counts.
    ACS cellular-only and device counts do not establish their intersection or
    current coverage, so any tablet quantity is a conditional upper bound.

    Args:
        rows: At most 65 unique, validated Mississippi tract evidence rows.
        budget_cents: Nonnegative integer USD cents.

    Returns:
        Ranked candidate and funded rows, versioned assumptions and exact totals.

    Raises:
        ValueError: The cohort is empty, too large or contains duplicate tracts,
            or the budget is outside the supported input type or range.
    """
    if type(budget_cents) is not int or budget_cents < 0:
        raise ValueError("The budget must be a nonnegative integer number of cents.")
    if not rows:
        raise ValueError("The discovery artifact has no covered tracts.")
    if len(rows) > 65 or len({r["geoid"] for r in rows}) != len(rows):
        raise ValueError("Allocation requires at most 65 unique covered tracts.")
    remaining = budget_cents
    result = []
    ranked = []
    for row in sorted(rows, key=lambda row: row["geoid"]):
        unserved = row.get("unserved_bsl_under_25_3_count")
        if unserved is None or unserved <= 0:
            result.append(_candidate(row, "wireline_subsidy", 0, "ineligible", "no_modeled_unserved_bsl"))
        else:
            total = row.get("total_bsl_locations")
            if not total or unserved > total:
                result.append(_candidate(row, "wireline_subsidy", 0, "ineligible", "invalid_modeled_bsl_counts"))
            else:
                gap = row.get("predicted_gap_pp")
                if gap is None or not math.isfinite(gap):
                    gap = row.get("observed_gap_pp") or 0
                ranked.append((row, 0.7 * max(0, min(gap, 25)) / 25 + 0.3 * unserved / total))

        cellular, no_device = row.get("hh_cellular_data_only_count"), row.get("hh_no_computing_device_count")
        offline = row.get("hh_no_internet_access_count")
        households = row.get("total_households")
        if households and offline is not None and offline >= households:
            result.append(_candidate(row, "tablet_kit", 0, "ineligible", "offline_tract_requires_connectivity"))
        elif cellular and no_device and cellular > 0 and no_device > 0:
            result.append(_candidate(row, "tablet_kit", min(cellular, no_device), "conditional",
                                     "coverage_and_household_eligibility_unverified"))
        else:
            result.append(_candidate(row, "tablet_kit", 0, "ineligible", "missing_connectivity_or_device_signal"))

    for row, priority in sorted(ranked, key=lambda item: (-item[1], item[0]["geoid"])):
        eligible = row["unserved_bsl_under_25_3_count"]
        funded = min(eligible, remaining // WIRELINE_CENTS)
        reason = "modeled_unserved_bsl_priority" if funded else "budget_below_unit_cost_or_exhausted"
        candidate = _candidate(row, "wireline_subsidy", eligible, "funded" if funded else "deferred", reason)
        candidate.update(funded_units=funded, cost_cents=funded * WIRELINE_CENTS, priority_score=round(priority, 6))
        if 0 < funded < eligible:
            candidate["reason_codes"].append("partial_budget_funding")
        result.append(candidate)
        remaining -= candidate["cost_cents"]

    return {"rule_version": RULE_VERSION, "cost_assumption_version": COST_VERSION, "budget_cents": budget_cents,
            "proposed_cents": budget_cents - remaining, "remaining_cents": remaining, "rows": result,
            "constraint_status": "within_budget"}


def demo_scorecard(approval: dict) -> dict:
    """Calculate the labeled 90-day fixture from an explicitly approved baseline.

    Args:
        approval: Verified approval document with the frozen KPI target and baseline.

    Returns:
        Simulated adoption metrics, variance in percentage points and a pending
        healthcare outcome with its missing-measurement reason.
    """
    active, enrolled = 30, 50
    target = approval["adoption_target_share"]
    return {"data_mode": "simulated", "reporting_window_days": 90, "metrics": [
        {"metric": "active_households", "numerator": active, "denominator": enrolled,
         "baseline": approval.get("adoption_baseline_share"), "target": target,
         "observed": active / enrolled, "unit": "share", "variance_pp": round(100 * (active / enrolled - target), 2),
         "source": "CareAtlas simulated 90-day fixture"},
        {"metric": "healthcare_outcomes", "status": "pending", "observed": None,
         "reason": "Compatible follow-up measurements are unavailable."}]}
