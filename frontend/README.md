# CareAtlas frontend

The Next.js planning workspace and contextual chat. The Python backend lives in `../agent/`.

The workspace keeps one selected scenario, run and tract, and sends the same three to Atlas. Both the budget control and chat retrieve the saved allocation by run ID, so Allocate, Equity and Proposal stay consistent when a planner changes the budget.

- [Frontend–backend contract v1](../docs/frontend-backend-contract.md): HTTP operations, streaming events, payloads, retries and demo acceptance cases.
- [Design brief](../docs/careatlas-design-prompt.md): screens and walkthrough.
- [Team playbook](../docs/careatlas-team-playbook.html): Mississippi data, scoring rules and team handoffs.

## Design system

Visual decisions live in [`../DESIGN.md`](../DESIGN.md): tokens, type roles, status shapes and the rules for colour. `src/app/globals.css` mirrors those tokens as CSS variables; change DESIGN.md first. A static specimen is in [`docs/design-system-preview.html`](docs/design-system-preview.html).

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. No environment variables or cloud credentials are needed: the app runs on fixtures.

## Status: fixture mode

No live model, agent or database is connected. The browser calls `/api/v1/*` exactly as the contract describes, and Next.js route handlers answer from an in-memory fixture backend. The header shows a "Fixture data" badge and every number carries a provenance label at the point of use.

| Layer | Status | Where |
|---|---|---|
| Tract measures, facilities, closures | Real starter data | `src/fixtures/tracts.json`, built from `../data/*.parquet` |
| Tract shapes | Real geometry from `tract_geom` | `src/fixtures/geo.json` |
| State and county outlines | Census cartographic boundary file `cb_2023_us_county_500k`, not in this repo | `src/fixtures/geo.json` |
| Predicted gap and drivers | **Fixture.** Ordinary least squares on the 65 tracts, standing in for BigQuery ML | `scripts/build_fixtures.py`, `src/fixtures/model.json` |
| Match rules, unit costs, score weights | **Fixture** (`rules-v1-fixture`, `cost-v0-fixture`) | `src/lib/fixture/engine.ts` |
| Allocation and equity audit | Computed by the fixture backend from the above | `src/lib/fixture/engine.ts` |
| Atlas | **Scripted.** Keyword intents, answers built from the saved run. No model call | `src/lib/fixture/atlas.ts` |
| Proposal draft | Template text filled from the saved run | `src/lib/fixture/proposal.ts` |
| Evaluate | **Simulated** example values | `src/lib/fixture/evaluation.ts` |

The fixture model is weak: leave-one-out mean absolute error is 1.31 pp against 1.32 pp for predicting the sample average. The methodology drawer says so and plots observed against predicted values.

Saved runs live in server memory. Restarting the dev server drops them; reload the page to open a new scenario.

## Connecting the real backend

Nothing under `src/components` imports the fixture code. To go live:

1. Replace the handlers in `src/app/api/v1/` with a proxy to the backend, or point `PREFIX` in `src/lib/api.ts` at it.
2. Delete `src/lib/fixture/` and `src/app/api/v1/fixture-controls/`.
3. Keep `src/fixtures/geo.json` (map shapes) unless the backend serves geometry.

`src/lib/types.ts` holds the contract types. `src/lib/api.ts` is the only place that calls `fetch`.

### Proposed additions to contract v1

The UI needs these and the contract does not define them yet. Each is marked "extension" in `src/lib/types.ts`.

| Addition | Why |
|---|---|
| `constraints.max_tablet_tracts` on `POST /scenarios/{id}/runs` and on `AllocationRun` | The "cap tablet kits at 15 tracts" scenario |
| `constraints.overrides[]` (`geoid`, `action` include or exclude, `reason`) on a run, and `override` on each allocation row | The planner adds or removes a tract from the recommended plan; the reason is carried into the proposal |
| `constraints.ranking` (`need` or `impact`) on a run, `impact` on each allocation row and `expected_impact` on the run | Lets the planner rank by expected added checkups per dollar. Uses placeholder assumptions (`impact-v0-placeholder`) that are not derived from the data |
| `GET /scenarios/{id}/evidence` | The workspace opens without calculating a plan, so evidence is needed before any run exists |
| `conditional_cents` on `AllocationRun` | Show the cost of conditional rows without counting it as proposed spending |
| `equity_audits` keyed by cohort on `AllocationRun` | Audit conditional tracts as well as funded ones |
| `units`, `score`, `rank` on allocation rows | Explain ordering and cost in the Allocate table |
| `inputs`, `rationale`, `need_rank`, `tablet_fit`, `near_closure` on evidence rows | Map layers, detail panel and filters |
| `sections`, `outstanding_verification` on `Proposal` | Render the memo with clickable citations |
| `GET /approvals/{id}/evaluation` | The simulated evaluation keyed to an approval event |
| `GET /model` | Model card, rules, costs and sources for the methodology drawer |
| `ui_hint` on the chat `completed` event | Lets Atlas open the relevant view, layer or tract |
| `409 scenario_frozen` on a run edit after approval | Approval freezes the scenario; edits need a revised scenario |

Not implemented in the fixture: stream resume with `Last-Event-ID`, authentication.

## The journey

1. **Understand the need** (Discover): explore tracts on the map and table. Nothing is decided here.
2. **Build the plan** (Allocate): the planner sets the budget and asks for a recommendation. No plan is calculated before that. The planner can then add or remove tracts, each with a required reason. A short equity summary sits next to the plan.
3. **Check who it reaches** (Equity): the full comparison with the covered sample.
4. **Write it up** (Proposal): the memo, including a Planner adjustments section, then explicit approval.

The view keys in code keep the contract's names (`discover`, `allocate`, `equity`, `proposal`).

## Screens and their data

| Screen | Reads | Notes |
|---|---|---|
| Header | `Scenario`, `AllocationRun.budget_cents` | Budget, scenario, run and scope stay visible |
| Plan · Discover | `GET /runs/{id}/evidence`, `geo.json` | Map layers: predicted gap, broadband (modeled), devices, facilities and closures, interventions. County filter drives the map extent. Uncovered counties are hatched |
| Plan · Allocate | `POST /scenarios/{id}/runs`, `GET /runs/{id}` | Budget and tablet cap controls. Diff against the previous run by GEOID and intervention |
| Plan · Equity | `AllocationRun.equity_audits` | Cohort against the covered Mississippi sample, with denominators |
| Plan · Proposal | `POST /runs/{id}/proposals`, `POST /proposals/{id}/approvals` | Explicit two-step approval. Approval opens Evaluate |
| Evaluate (four views) | `GET /approvals/{id}/evaluation` | All reported values simulated. Outcomes pending |
| Atlas | `POST /sessions/{id}/messages` (SSE) | Follows `run_saved` to fetch the run; never trusts stream text for totals |
| Methodology drawer | `GET /model` | Also holds the fixture control that fails the next recalculation |

States covered: loading skeletons, empty filter results, unavailable equity cohort (zero budget), invalid budget, failed recalculation with retry (the last saved run stays on screen), frozen scenario, pending outcomes.

## Fixture values to replace

| Value | Fixture |
|---|---|
| Wireline match | Predicted gap above 0 and at least 25% of locations modeled as unserved |
| Tablet match | Under 25% unserved, at least 5% of households with no device, at least 8% cellular-only. No predicted-gap screen |
| Wireline cost | $2,400 per location, at most 150 locations per tract |
| Tablet cost | $550 per kit, at most 200 kits per tract |
| Score | 60% predicted need, 25% units, 15% units per dollar, min-max scaled |
| Selection | Whole projects in score order, GEOID tie-break, skip a project that does not fit and continue |
| Conditional rows | Hold no budget (contract v1). Every tablet candidate is conditional because the data has no cellular coverage measure |
| Impact assumptions | 15% of reached adults without a checkup get one after a wireline connection (range 5–25%); 10% for a tablet kit (0–20%); one household per unit; clinic-distance weight ×1, ×1.25, ×1.5 at under 10 km, under 25 km, further |
| Evaluation | 30 of 50 active (60% against 80%), locations connected at 35% of plan, rural and urban splits |

Results on the fixture: at $2,000,000, six wireline projects are funded for $1,987,200; at $1,400,000, four are funded for $1,267,200 and two move to deferred. A cap of 15 defers two of the 17 tablet candidates.

## Rebuilding the fixtures

From the repository root, with the Census county shapefile unzipped somewhere local:

```bash
uv run --with duckdb --with numpy python frontend/scripts/build_fixtures.py data path/to/cb_2023_us_county_500k.shp frontend/src/fixtures
```

## Checks

```bash
npm run lint
```

```bash
npm run build
```

There are no automated tests yet. The walkthrough was checked by hand in a browser at 1440×900.
