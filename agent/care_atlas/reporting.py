"""Render proposal exports from immutable run and Discovery artifacts.

ReportLab draws the budget chart in the PDF. The CSV preserves the exact tract
evidence references and reason codes used to derive the headline totals.
"""

import csv
from io import BytesIO, StringIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


def render_proposal(run: dict, evidence: dict, allocation_uri: str) -> tuple[dict, bytes, bytes]:
    """Build a deterministic report and chart from one allocation and its evidence.

    Args:
        run: Verified saved allocation containing cents, units and reason codes.
        evidence: The Discovery result referenced by the run.
        allocation_uri: Session-scoped reference to the exact allocation.

    Returns:
        Draft metadata, PDF bytes with the budget chart, and UTF-8 CSV bytes.
        The caller persists these artifacts and attaches their references.
    """
    wireline = sum(row["funded_units"] for row in run["rows"] if row["intervention"] == "wireline_subsidy")
    conditional = sum(row["candidate_units"] for row in run["rows"] if row["status"] == "conditional")
    chart = {"Proposed spending": run["proposed_cents"], "Remaining budget": run["remaining_cents"]}
    proposal = {"allocation_uri": allocation_uri, "discovery_uri": run["discovery_uri"],
                "budget_cents": run["budget_cents"], "chart_cents": chart, "funded_wireline_bsls": wireline,
                "conditional_tablet_upper_bound": conditional, "sources": evidence["sources"], "status": "draft"}
    stream = BytesIO()
    pdf = canvas.Canvas(stream, pagesize=letter, invariant=True)
    pdf.setTitle("CareAtlas Track 2 grant proposal")
    pdf.setFont("Helvetica-Bold", 24)
    pdf.drawString(54, 733, "CareAtlas grant proposal")
    pdf.setFont("Helvetica", 11)
    pdf.drawString(54, 707, "Draft for planner review | Mississippi Track 2")
    pdf.drawString(54, 675, f"Proposed wireline subsidies cover {wireline:,} modeled serviceable locations.")
    pdf.drawString(54, 657, f"Up to {conditional:,} tablet kits remain conditional on coverage and eligibility.")
    pdf.drawString(54, 639, f"Budget: ${run['budget_cents'] / 100:,.2f}. Unit prices are demo assumptions.")
    y = 595
    for (label, cents), color in zip(chart.items(), ("#145F56", "#7B8F9B")):
        pdf.setFillColor(colors.black)
        pdf.drawString(54, y, f"{label}  ${cents / 100:,.2f}")
        pdf.setFillColor(colors.HexColor(color))
        pdf.rect(54, y - 19, 420 * cents / max(run["budget_cents"], 1), 10, fill=1, stroke=0)
        y -= 54
    pdf.setFillColor(colors.black)
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(54, 465, "Data sources")
    pdf.setFont("Helvetica", 9)
    for index, source in enumerate(evidence["sources"]):
        pdf.drawString(54, 445 - index * 15, source)
    pdf.drawString(54, 312, "Use the companion CSV to trace each recommendation to its tract, rule and evidence.")
    pdf.drawString(54, 290, f"Rule {run['rule_version']} | costs {run['cost_assumption_version']}")
    pdf.showPage()
    pdf.save()

    csv_stream = StringIO(newline="")
    columns = ("geoid", "county_name", "intervention", "status", "unit", "candidate_units", "funded_units",
               "cost_cents", "reason_codes", "observed_gap_pp", "predicted_gap_pp", "drivers", "evidence_uri")
    writer = csv.DictWriter(csv_stream, fieldnames=columns, extrasaction="ignore")
    writer.writeheader()
    by_geoid = {row["geoid"]: row for row in evidence["rows"]}
    for row in run["rows"]:
        source = by_geoid[row["geoid"]]
        drivers = "; ".join(f"{d['feature']} ({d['signed_contribution_pp']:+g} pp)" for d in source["drivers"])
        writer.writerow({**row, "reason_codes": ";".join(row["reason_codes"]),
                         "observed_gap_pp": source["observed_gap_pp"], "predicted_gap_pp": source["predicted_gap_pp"],
                         "drivers": drivers, "evidence_uri": run["discovery_uri"]})
    return proposal, stream.getvalue(), csv_stream.getvalue().encode()
