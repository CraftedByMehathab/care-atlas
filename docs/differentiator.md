# CareAtlas differentiator

## From a checkup gap to an auditable grant decision

A Mississippi grants manager needs to know where broadband and device funding can help, how much a proposed intervention costs, and what evidence supports it. CareAtlas combines a live BigQuery ML explanation of a tract's predicted routine-checkup gap with a deterministic grant calculator. A reviewer can trace each proposed dollar and each conditional tablet count back to the data and rules that produced it.

## Worked example for Bolivar County

Census tract `28011950100` illustrates why a health indicator and a funding decision answer different questions.

| Evidence | Value | How CareAtlas uses it |
|---|---:|---|
| 2023 routine checkup rate | 85.70% vs. an 83.61% Mississippi benchmark | The CDC-based gap is **−2.09 percentage points**. The calculator defines a positive gap as a tract below the benchmark. |
| Predicted checkup gap | **−1.42 percentage points** | The live BigQuery ML random forest (`m_ms_track2_rf`) explains its prediction with signed contributions. The three returned for this tract were diabetes prevalence **−1.0749**, poverty rate **−0.1720**, and cellular-only internet share **−0.0952** percentage points. |
| Nearest safety-net clinic | **15.52 km** straight-line distance | Spatial context for the planner. The nearest facility in the source data was Delta Health Center in Mound Bayou. |
| Modeled wireline need | **471 of 1,397** broadband-serviceable locations below 25/3 Mbps | The unserved share contributes to wireline priority even though this tract's estimated checkup rate is above the benchmark. |
| ACS device and connectivity counts | **189** cellular-only households and **103** households without a computing device | The smaller count, **103**, is an upper bound on the overlap. It gives the planner a quantity to verify before funding devices. |

**What the $1.4 million budget buys in the demo.** At the assumed **$2,500 per location**, the budget could cover up to 560 locations. The tract has 471 eligible modeled locations, so the calculator proposes **$1,177,500** in wireline subsidies and leaves **$222,500** unspent. It marks **103 potential tablet kits** as conditional and funds **zero** until household eligibility and usable coverage are verified.

## What runs in code

| Step | Implementation | Reviewable output |
|---|---|---|
| Explain the health gap | The Track 2 planner's `explain_ms_tract_barriers` tool calls `ML.EXPLAIN_PREDICT` on the team's BigQuery ML model. Atlas Discovery reads a saved prediction from the team plan and captures the tract evidence and query provenance. | Predicted gap, local feature contributions, clinic context, and a Discovery JSON with source tables, snapshot ID, and BigQuery job ID. [Live tool](../agent/ms_grant_planner/agent.py#L233) · [BigQuery adapter](../agent/care_atlas/tools/bigquery.py) · [Model SQL](../sql/ms_track2_bqml_pipeline.sql) |
| Calculate the grant | The Python allocator ranks eligible wireline candidates by 70% normalized checkup gap and 30% modeled unserved location share, with GEOID as the tie-breaker. It clips the gap to 0–25 percentage points and divides it by 25. It spends in integer cents under the budget cap and records each decision's reason. | Funded, conditional, deferred, or ineligible rows, exact totals, the evidence reference, and the rule and unit-cost versions. [Allocation code](../agent/care_atlas/planning.py#L45) |
| Audit and export | After the allocator selects the funded cohort, the equity audit compares its average tract demographic shares with the covered Mississippi sample and reports both denominators. Proposal renders a PDF budget chart and line-item CSV from the same saved allocation. | An audit and exports that let reviewers check the funded cohort and reproduce the budget calculation. The ranking excludes audit demographics. [Equity audit](../agent/care_atlas/tools/bigquery.py#L189) · [Report renderer](../agent/care_atlas/reporting.py) |

The CDC PLACES rate is a small-area estimate for adults. BigQuery ML contributions describe how inputs affect the model's prediction. Wireline units count modeled serviceable locations. Measuring actual household connections requires deployment records. Estimating additional checkups would require follow-up outcomes and an evaluation design. [CDC PLACES methodology](https://www.cdc.gov/places/methodology/index.html) · [BigQuery ML explainability](https://docs.cloud.google.com/bigquery/docs/xai-overview)

## Reproduce the demo

1. In the Track 2 planner, ask “For Mississippi tract `28011950100`, use `explain_ms_tract_barriers` with the random forest model. Show the predicted gap, three signed contributions and the nearest safety-net clinic distance.” [Track 2 planner](https://care-atlas-ms-track2-gkqil37uvq-ue.a.run.app/)
2. With Google Cloud access configured, run the Atlas proposal scenario from the repository root. The scenario uses the same tract and the team's saved prediction. [Setup and permissions](run-guide.md#set-up-access) · [Scenario prompts](../scripts/scenarios/proposal.md)

   ```bash
   bash scripts/run-scenario.sh proposal
   ```

3. Open the generated `run.json` and locate the proposal JSON, PDF and CSV. Follow the proposal's `allocation_uri` to the saved budget and the allocation's `discovery_uri` to the evidence. Check that the CSV exposes the same reason codes and that the PDF spending and balance sum to **$1.4 million**. [Output locations](run-guide.md#run-and-inspect-a-scenario)

For a second check, run `bash scripts/run-scenario.sh budget-revision`. It compares **$2 million** and **$1.4 million** across the covered cohort in one session using the same Discovery evidence. For source review without cloud access, the unit tests cover exact budget reconciliation, conditional tablets, and agreement between the report and allocation. [Budget revision prompts](../scripts/scenarios/budget-revision.md) · [Backend tests](../agent/tests/test_care_atlas.py)
