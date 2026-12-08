# CareAtlas

**Agents for Impact 2026 · State: Mississippi · Track 2: broadband and device grant cycle**

CareAtlas is a planning assistant for a state broadband grants manager. It ranks 65 Mississippi census tracts by predicted routine-checkup gap, explains each prediction with live BigQuery ML attributions, and allocates a fixed grant between two interventions: **wireline subsidies** and **cellular tablet kits**. It then audits who the funded plan reaches.

| | |
|---|---|
| Live demo | [Track 2 GIS planner on Cloud Run](https://care-atlas-ms-track2-gkqil37uvq-ue.a.run.app/) |
| ADK developer UI | [Same service, `/adk/dev-ui/`](https://care-atlas-ms-track2-gkqil37uvq-ue.a.run.app/adk/dev-ui/) |
| Worked example | [docs/differentiator.md](docs/differentiator.md) |
| Architecture | [docs/architecture.md](docs/architecture.md) |
| Challenge brief | [docs/challenge-brief.md](docs/challenge-brief.md) |

## What it does

1. **Explain.** A custom tool runs `ML.EXPLAIN_PREDICT` at conversation time and returns each tract's predicted checkup gap with its top three signed drivers.
2. **Match.** Connectivity rules assign each tract a wireline subsidy, tablet kits, both, or no award. Tablet-only awards are blocked in 27 dead-zone tracts, where tablets could not connect.
3. **Budget.** A deterministic allocator funds tracts in priority order under a hard cap. Change the budget and the funded list changes with it.
4. **Audit.** After allocation, an equity audit compares the funded tracts with all 65. Demographic columns are never model inputs.
5. **Stay in scope.** Guardrails keep answers to Mississippi, to read-only SQL, and to the two Track 2 interventions.

## What is deployed

| Build | Where | Code | Notes |
|---|---|---|---|
| **Track 2 GIS planner** (the live demo) | Cloud Run, `us-east1` | [`agent/ms_grant_planner/`](agent/ms_grant_planner/), [`agent/main.py`](agent/main.py), [`agent/static/`](agent/static/) | One ADK agent with four custom Python tools and Google's managed BigQuery MCP server. Serves the map, budget controls and chat. |
| **Atlas multi-agent planner** | Agent Runtime, `us-central1` | [`agent/care_atlas/`](agent/care_atlas/) | Atlas delegates to Discovery, Allocation, Proposal and Evaluation specialists. Saves runs and exports a PDF and CSV. Driven by the [scenario scripts](scripts/README.md). |
| **Next.js workspace** | Not part of the live demo | [`frontend/`](frontend/) | Landing page, sign-in and planning workspace, running on fixtures. See [frontend/README.md](frontend/README.md). |

Both agent builds read the same BigQuery dataset and models. They use different provisional unit costs: the Cloud Run planner uses $1,200 per wireline location and $450 per tablet kit; Atlas uses $2,500 and $500. All unit costs are demo assumptions.

The Cloud Run planner's four tools are `explain_ms_tract_barriers`, `allocate_ms_track2_grant_budget`, `run_ms_equity_audit` and `get_ms_model_validation_report`.

## Data

Five BigQuery tables in `a4i_telehealth`. The models and plan use Mississippi's 65 sample tracts: five Delta counties plus Hinds County as the urban comparator.

| Table | Source | Real or modeled |
|---|---|---|
| `cdc_tract_health_utilization` | CDC PLACES, 2023 | Real. Supplies the target, `checkup_gap_pct_pts`. |
| `acs_income_and_device_ownership` | US Census ACS 5-year | Real. Its `audit_*` shares are used only after allocation. |
| `fcc_broadband_coverage_by_tract` | FCC Broadband Data Collection benchmarks | **Modeled**, not raw filings. |
| `active_health_facilities_registry` | CMS NPPES organisations with HRSA shortage scores | Real. No individual clinicians. |
| `historical_facility_closures_10yr` | UNC Sheps Center and deactivated NPIs | Real. |

## Model and validation

Two BigQuery ML models predict `checkup_gap_pct_pts` from the same 12 features. The live planner explains with the random forest. SQL: [`sql/ms_track2_bqml_pipeline.sql`](sql/ms_track2_bqml_pipeline.sql).

| | Training R² (57 tracts) | Held-out R² (8 tracts) | Held-out mean absolute error |
|---|---|---|---|
| `m_ms_track2_linear` (linear regression, L2 = 1.0) | 0.30 | 0.66 | 0.52 pct pts |
| `m_ms_track2_rf` (random forest, depth 3) | 0.76 | 0.61 | 0.66 pct pts |
| Baseline: predict the rural or urban average | n/a | n/a | 0.70 pct pts |

The holdout is 8 of 65 tracts, so these figures are directional. The linear model scoring higher on held-out data than on training data is a sign of how small that holdout is.

**Leakage and bias controls**

- `routine_checkup_within_1yr_pct` and `state_mean_checkup_pct` are excluded. They define the target.
- `satellite_only_bsl_count` is excluded. It duplicates `unserved_bsl_under_25_3_count` on every row.
- No `audit_*` demographic column is a feature.
- Household counts are converted to shares before training.

Features: `unserved_bsl_share`, `underserved_bsl_share`, `no_internet_share`, `cellular_only_share`, `no_device_share`, `no_vehicle_rate`, `poverty_rate`, `uninsured_adults_pct`, `diabetes_pct`, `nearest_safety_net_km`, `closed_facility_within_25km`, `rural_urban_context`.

## The plan at $2M

Figures from the live Cloud Run planner.

| Budget | Funded tracts | Wireline locations | Tablet kits | Spent | Unspent |
|---|---|---|---|---|---|
| $2,000,000 | 6 | 1,358 | 779 | $1,980,150 | $19,850 |
| $1,400,000 | 5 | 1,021 | 325 | $1,371,450 | $28,550 |

**Equity audit at $2M** (unweighted tract averages, 6 funded tracts against all 65)

| Metric | Funded | All 65 |
|---|---|---|
| Rural tracts | 66.7% | 72.3% |
| Poverty rate | 25.3% | 31.2% |
| Black residents | 68.8% | 76.7% |
| Hispanic residents | 1.7% | 1.6% |
| Households with no vehicle | 14.8% | 12.0% |

The funded tracts are less poor than the sample. The audit reports that to the board.

## Limits

- **Small sample.** 65 tracts, 8 held out. Treat accuracy figures as directional.
- **The strongest driver is diabetes prevalence, not broadband.** Tracts with more chronic illness report more routine checkups, so higher diabetes goes with a smaller gap (correlation −0.72 across the 65 tracts). The model ranks need; the connectivity data chooses the intervention. Drivers are associations, not causes.
- **Some gaps are not fixable with this grant.** The highest-gap tract, Hinds `28049001500` (+5.51 points), gets no award: it has 50.6% fiber coverage and 0.8% of households without a device.
- **Broadband coverage is modeled,** and clinic distances are straight-line.
- **Greedy allocation.** Tracts are funded in priority order and skipped if they do not fit. It does not search for the best combination.
- **Legacy bucket names.** Some plan-table bucket names still contain `KIOSK` (for example `DEAD_ZONE_WIRELINE_PLUS_KIOSK`). Kiosk funding is fixed at zero in the allocator; those tracts receive wireline subsidies only.
- **Cellular coverage is inferred** from the share of cellular-only households, not from carrier coverage data.

## Repository map

| Path | What it is |
|---|---|
| [`agent/`](agent/) | Both ADK builds, the Cloud Run service and its map UI, tests. Setup in [agent/README.md](agent/README.md). |
| [`frontend/`](frontend/) | Next.js workspace on fixtures. |
| [`sql/`](sql/) | BigQuery feature view and model DDL. |
| [`data/`](data/) | Starter parquet tables from the challenge. |
| [`notebooks/`](notebooks/) | Challenge load-and-explore notebook. |
| [`scripts/`](scripts/) | Data loader and Atlas scenario runner. |
| [`docs/`](docs/) | Architecture, worked example, run guide, team playbook, front end–back end contract, challenge brief. |
| `.agents/`, `.claude/`, `.codex/`, `AGENTS.md` | Configuration for the coding assistants the team used. Not part of the application. |

## Run it

- **Use the live demo:** open the [Track 2 GIS planner](https://care-atlas-ms-track2-gkqil37uvq-ue.a.run.app/).
- **Run the agents locally or against Agent Runtime:** [agent/README.md](agent/README.md) and [docs/run-guide.md](docs/run-guide.md).
- **Run the front end:** [frontend/README.md](frontend/README.md).
- **Load the data:** [scripts/README.md](scripts/README.md).

## License

Apache 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
