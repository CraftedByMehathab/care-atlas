# CareAtlas frontend–backend contract

**Status — proposed v1 for parallel development.** The routes and examples below describe the intended interface. The examples use fixture IDs. The frontend and backend owners should review changes to paths, field meanings or events together before wiring the live demo.

The Next.js app in `frontend/` owns presentation, local selection and explicit approval actions. The backend in `agent/` owns authorization, session mapping, evidence, budget calculations and persisted runs. Atlas is the only conversational contact. Atlas delegates to Evidence, Allocation, Equity and Proposal specialists on Google Agent Runtime. The backend uses Google's managed BigQuery MCP and a custom BigQuery ML explanation tool. The browser consumes the application contract below. Cloud credentials and raw agent/tool events stay server-side.

## Operations

Paths are relative to the proposed same-origin prefix `/api/v1`. A server-side adapter can provide that prefix whether the team puts it in the Next.js server or a separate FastAPI service. Use JSON except for the chat response. The server resolves the signed-in user and checks access to each referenced session, scenario and run.

| Interaction | Request | Successful response |
|---|---|---|
| Open a workspace | `POST /scenarios` with `state_code`, `county_fips`, `budget_cents` | `201` with `scenario_id`, `session_id` and `current_run_id: null`. An empty county list selects the covered Mississippi sample. |
| Open or refresh a workspace | `GET /scenarios/{scenario_id}` | `200` with the same IDs and the current scope and budget. |
| Calculate or edit a budget | `POST /scenarios/{scenario_id}/runs` with `budget_cents` and `base_run_id` (null for the first run) | `201` with the saved `AllocationRun`. The previous run remains addressable. Chat uses the same allocation operation. |
| Render Allocate and Equity | `GET /runs/{run_id}` | `200` with the saved `AllocationRun`, including allocation rows, totals and its equity audit. |
| Render Discover and open tract evidence | `GET /runs/{run_id}/evidence` | `200` with `run_id` and ranked `rows` of tract evidence. The UI can filter and select locally across the 65 supplied tracts. |
| Talk to Atlas | `POST /sessions/{session_id}/messages` with `text`, `scenario_id`, `base_run_id` and nullable `selected_geoid` | `200 text/event-stream`. The UI renders Atlas's answer and follows saved resource IDs. |
| Draft or reopen the memo | `POST /runs/{run_id}/proposals` with an empty object, then `GET /proposals/{proposal_id}` | `201` on creation, `200` on read. Fields include `proposal_id`, `version`, `run_id`, `draft_text`, `evidence_refs` and nullable `approval_event_id`. |
| Approve demo proposal | `POST /proposals/{proposal_id}/approvals` with `run_id` and `version` | `201` with `approval_event_id`, `proposal_id`, `version` and `run_id`. Freeze the proposal version, run, KPI baselines and targets. The UI opens Evaluate for that approval. |

For Evaluate, key the labeled simulation fixture to the approval event and reporting window. Show the baseline, target, observed value, unit, denominator, source and variance. The 90-day example has 30 active households out of 50 enrolled, yielding 60% against an 80% target (−20 percentage points). Display unmeasured healthcare outcomes as pending. Link a revised scenario back to its source evaluation.

## Response fields and units

| Payload | Fields the UI consumes |
|---|---|
| AllocationRun | `schema_version` (1), `data_mode` (`live` or `fixture`), `scenario_id`, `run_id`, nullable `base_run_id`, `snapshot_id`, `model_id`, `rule_version`, `cost_assumption_version`, `budget_cents`, `proposed_cents`, `remaining_cents`, `constraint_status`, `rows`, `equity_audit`. |
| Allocation row | `geoid`, `intervention` (`wireline_subsidy` or `tablet_kit`), `status` (`funded`, `conditional`, `deferred`, `ineligible`), `cost_cents`, nullable `potential_households`, `reason_codes` and a human-readable `reason`. Compare runs by GEOID and intervention. Only funded rows contribute to proposed spending. |
| Evidence row | `census_tract_geoid` (same key as allocation `geoid`), `county_fips`, `predicted_gap_pp`, `observed_gap_pp`, up to three `drivers` with `feature` and signed `signed_contribution_pp`, `recommendation`, `verification_status`, `reason_codes` and `evidence_refs`. Each evidence reference includes a display label and a source or snapshot identifier. |
| Equity audit | `run_id`, `status` (`available` or `unavailable`), `comparison_scope`, `groups` and nullable `reason`. For each metric return selected and baseline shares, their respective denominators and `delta_pp`. The comparison scope is the covered Mississippi sample. An empty funded cohort returns unavailable with a reason. |

Amounts are integer USD cents. A zero budget is valid. A negative budget is invalid. Shares use 0–1 and gaps use percentage points. GEOIDs and county FIPS are strings of 11 and 5 digits respectively. Missing measurements carry a null and an explanation. Render modeled broadband, predicted gaps, estimated reach and simulated results with those labels at the point of use.

## Streaming, retries and failures

For each POST the client sends an opaque `Idempotency-Key` and reuses it for a retry of that user action. The backend scopes the key to the caller and operation. A duplicate allocation or approval returns the original result. Reusing a key with different input or editing against a stale `base_run_id` returns `409`. On a stale edit the UI fetches the scenario and shows the newer run before offering another edit.

Each chat event has an increasing SSE `id` within its message, an `event` name and JSON `data`. All events include `message_id`. These names belong to CareAtlas and are independent of ADK event classes.

| Event | Additional data | Frontend behavior |
|---|---|---|
| `specialist_started` | `specialist` | Show progress such as “Checking tract evidence”. May occur zero or more times. |
| `answer_delta` | `text` | Append Atlas's text in event order. |
| `run_saved` | `scenario_id`, `run_id` | Fetch the committed run. Update the table only if its scenario is still selected. |
| `completed` | Nullable `run_id`, nullable `proposal_id` | Finish the turn. A conversational answer can complete without creating a run. |
| `failed` | `code`, `message`, `retryable`, `request_id` | Finish the turn with a recoverable UI state. Keep the last saved run accessible. |

These example frames show a hypothetical budget edit after authentication.

```text
id: 1
event: specialist_started
data: {"message_id":"msg_demo","specialist":"allocation"}

id: 2
event: run_saved
data: {"message_id":"msg_demo","scenario_id":"scenario_demo","run_id":"run_1_4m"}

id: 3
event: completed
data: {"message_id":"msg_demo","run_id":"run_1_4m","proposal_id":null}
```

A finished stream has one terminal event. If the connection drops, repeat the same POST and key with the last processed SSE ID in `Last-Event-ID`. The service resumes after that ID for the original message. Deduplicate by message and event ID. A failure after headers are sent uses `failed`. Before streaming, HTTP errors use `{"error":{"code":"…","message":"…","retryable":false,"request_id":"…"}}`. Use `401/403` for authentication or access, `404` for an unknown resource, `409` for conflicts, `422` for invalid inputs and `503` for temporary upstream failure. The request ID lets the backend owner find the corresponding Cloud logs and trace.

## First integration check

1. Create a fixture scenario with `{"state_code":"MS","county_fips":[],"budget_cents":200000000}`. Calculate the first run with `base_run_id: null`.
2. Select a tract and send Atlas its GEOID and the current run ID. Verify that the evidence drawer and answer reference the same tract and snapshot.
3. Change the budget to `140000000` in chat. Open the run named by `run_saved`. Funded costs plus remaining cents equal the new budget, and an unverified tablet candidate stays conditional. Repeat the equivalent edit from the budget control against an identical starting scenario and compare rows and totals.
4. Interrupt and reconnect the stream. Check that one edit produces one new run. Exercise zero funded tracts and an upstream timeout, including the unavailable audit and the last successful allocation.
5. Draft a memo for the selected run. Verify that only the explicit approval action freezes that proposal version and that Evaluate labels its fixtures as simulated.
