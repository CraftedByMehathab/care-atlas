# CareAtlas frontend–backend contract

**Status — hosted backend available, browser adapter implemented on fixtures.** The Next.js app implements every route below on a fixture backend (frontend/docs/PLAN.md 4a to 4e). Connecting it to Atlas on Agent Runtime waits on the planning operations in PLAN.md 4.0. Fields and routes marked *added* came from that implementation and await the backend owner's review. Atlas on Agent Runtime supports managed sessions, ADK event streaming, live discovery and allocation, and private board memo exports. [Run the hosted backend and download example artifacts](run-guide.md)

The Next.js app in `frontend/` owns presentation, local selection and explicit approval actions. The backend in `agent/` owns authorization, session mapping, evidence, budget calculations and persisted runs. Atlas is the only conversational contact. Atlas delegates to Discovery, Allocation, Proposal and Evaluation. Allocation produces the equity audit for the saved run. Cloud credentials and raw agent and tool events stay server-side. [CareAtlas architecture](architecture.md)

The browser flow is **Discover → Proposal → Adjust → Evaluate**. Discovery shows evidence. Proposal shows the first saved allocation. Adjust saves a new allocation against the same inputs unless the planner changes scope. Evaluate shows estimated reports and the board memo for the selected saved run. The deployed 90-day simulation remains a separate backend scenario.

The adapter translates ADK events into application SSE events and resolves runtime artifact references to opaque application IDs. Use the runtime session for conversation history and the saved artifact for decision facts. The browser receives authorized download routes for exhibits and keeps the active scenario, run, GEOID and memo approval aligned with Atlas.

## Operations

Paths are relative to the proposed same-origin prefix `/api/v1`. A server-side adapter can provide that prefix whether the team puts it in the Next.js server or a separate FastAPI service. Use JSON except for the chat response. The server resolves the signed-in user and checks access to each referenced session, scenario and run.

| Interaction | Request | Successful response |
|---|---|---|
| Read the signed-in account | `GET /me` | `200` with `id`, `name` and `email`. Implemented in the Next.js pilot. |
| List workspaces (*added*) | `GET /scenarios` | `200` with `scenarios`, newest first, each as returned by `GET /scenarios/{scenario_id}`. |
| Open a workspace | `POST /scenarios` with `state_code`, `county_fips`, `budget_cents` | `201` with `scenario_id`, `session_id` and `current_run_id: null`. An empty county list selects the covered Mississippi sample. |
| Open or refresh a workspace | `GET /scenarios/{scenario_id}` | `200` with the same IDs, the current scope and budget, and (*added*) `runs`: the run history with `run_id`, `sequence`, `base_run_id`, `budget_cents`, `source` (`control` or `chat`) and `created_at`. |
| Calculate or edit a budget | `POST /scenarios/{scenario_id}/runs` with `budget_cents` and `base_run_id` (null for the first run) | `201` with the saved `AllocationRun`. The previous run remains addressable. Chat uses the same allocation operation. |
| Render Proposal or Adjust | `GET /runs/{run_id}` | `200` with the saved `AllocationRun`, including allocation rows, totals and its equity audit. |
| Render Discover and open tract evidence | `GET /runs/{run_id}/evidence` | `200` with `run_id` and ranked `rows` of tract evidence. The UI can filter and select locally across the 65 supplied tracts. |
| Talk to Atlas | `POST /sessions/{session_id}/messages` with `text`, `scenario_id`, `base_run_id` and nullable `selected_geoid` | `200 text/event-stream`. The UI renders Atlas's answer and follows saved resource IDs. |
| Render Evaluate projections | `GET /runs/{run_id}/reports` | `200` with `run_id`, projected spending, estimated reach, equity audit and nullable `proposal_id`. |
| Draft or reopen the board memo | `POST /runs/{run_id}/proposals` with an empty object, then `GET /proposals/{proposal_id}` | `201` on creation, `200` on read. Fields include `proposal_id`, `version`, `run_id`, `draft_text`, `evidence_refs`, downloadable `artifacts` and nullable `approval_event_id`. |
| Download a board memo export | `GET /artifacts/{artifact_id}/download` | `200` with the verified PDF or CSV, MIME type and download filename. Recheck the caller's access to the associated saved run before serving bytes. |
| Render the Discover map (*added*) | `GET /map` | `200` with projected tract shapes by GEOID, county outlines, facilities and closures. No funding figures. |
| Approve the board memo | `POST /proposals/{proposal_id}/approvals` with `run_id` and `version` | `201` with `approval_event_id`, `proposal_id`, `version` and `run_id`. Freeze the memo version and its run. |

When `run_saved` announces a revised allocation, Evaluate refreshes the reports for that run. If its memo is pending, show the report data and request the memo for that same run. The proposal routes refer to the board memo displayed in Evaluate. The Proposal step loads the initial allocation by `run_id`.

## Response fields and units

| Payload | Fields the UI consumes |
|---|---|
| AllocationRun | `schema_version` (1), `data_mode` (`live` or `fixture`), `scenario_id`, `run_id`, *added* `sequence`, `source` and `created_at`, nullable `base_run_id`, `snapshot_id`, nullable `model_id`, `rule_version`, `cost_assumption_version`, `budget_cents`, `proposed_cents`, `remaining_cents`, `constraint_status`, `rows`, `equity_audit`. |
| Allocation row | `geoid`, *added* `county_name`, `candidate_units`, `funded_units` and `unit_cost_cents`, `intervention` (`wireline_subsidy` or `tablet_kit`), `status` (`funded`, `conditional`, `deferred`, `ineligible`), `cost_cents`, nullable `potential_households`, `reason_codes` and a human-readable `reason`. Compare runs by GEOID and intervention. Only funded rows contribute to proposed spending. |
| Evidence row | `census_tract_geoid` (same key as allocation `geoid`), `county_fips`, `predicted_gap_pp`, `observed_gap_pp`, up to three `drivers` with `feature` and signed `signed_contribution_pp`, `recommendation`, `verification_status`, `reason_codes` and `evidence_refs`. *Added*: `county_name`, `tract_label`, the observed checkup rate and state mean, household connectivity and device counts, modeled serviceable and unserved locations, and the nearest safety-net clinic and closure. Each evidence reference includes a display label and a source or snapshot identifier. |
| Equity audit | `run_id`, `status` (`available` or `unavailable`), `comparison_scope`, `groups` and nullable `reason`. For each metric return selected and baseline shares, their respective denominators and `delta_pp`. The comparison scope is the covered Mississippi sample. An empty funded cohort returns unavailable with a reason. |
| Projected reports | `run_id`, `proposed_cents`, `remaining_cents`, `spending_by_intervention`, nullable `estimated_household_reach`, nullable `reach_unavailable_reason`, `equity_audit` and nullable `proposal_id`. Display reach and spending forecasts as estimates. |
| Board memo artifacts | `artifact_id`, `kind` (`proposal_pdf` or `proposal_csv`), `content_type` and display filename. The adapter maps each ID to a private runtime artifact. |

Amounts are integer USD cents. A zero budget is valid. A negative budget is invalid. Shares use 0–1 and gaps use percentage points. GEOIDs and county FIPS are strings of 11 and 5 digits respectively. Missing measurements carry a null and an explanation. Label modeled broadband, predicted gaps and estimated reach at the point of use.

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
5. Open Evaluate after the change. Verify the projections, audit and memo use the selected run, export its PDF and CSV, and confirm that explicit approval freezes that memo version and run.
