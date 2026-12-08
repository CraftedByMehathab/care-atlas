# CareAtlas agent development guide

Start each feature with the [team implementation playbook](docs/careatlas-team-playbook.html). It is the project blueprint for CareAtlas scope, team handoffs, data rules and release criteria. CareAtlas helps a Mississippi broadband grants manager choose between wireline subsidies and cellular tablet kits across the 65 covered tracts.

## Responsibilities

- Atlas is the planner's contact. It reads the selected scenario, run and tract, delegates bounded tasks, and presents one answer. Atlas, Evidence, Allocation, Equity and Proposal are Python ADK agents hosted on Google Agent Runtime. Use Gemini on Google Cloud. A shared deployment is the proposed starting point.
- Evidence uses the managed BigQuery MCP for a real evidence lookup and a custom, parameterized BigQuery ML tool for live `ML.EXPLAIN_PREDICT`. Return the model and snapshot IDs, source references and up to three signed drivers per tract. Confirm the model and explanation SQL with the data owner.
- Allocation calls deterministic code for eligibility, stable ranking, integer-cent arithmetic and hard caps. Chat and direct budget edits call the same operation. Keep unverified coverage conditional and store a fresh run for each accepted edit.
- Equity calculates shares and percentage-point differences after allocation using the funded cohort and covered Mississippi sample. Keep audit demographics out of predictors and ranking. Return the denominator and explain unavailable results.
- Proposal builds a cited draft from a single saved allocation and audit. Only an explicit user action freezes the proposal version, run, KPI baselines and targets for Evaluate. Atlas explains evaluation metrics computed in code. Mark simulated observations at the point of use.

## Application and operations

The Next.js workspace consumes the [proposed v1 contract](docs/frontend-backend-contract.md). Keep authentication, cloud credentials and ADK tool calls server-side. Stream Atlas text and specialist progress through the application API. A saved-run event lets the UI fetch authoritative rows and totals. Use the contract's retry rules to avoid a second allocation after a disconnect.

Use Google Cloud for hosted services and resources. The proposed stack uses managed sessions for conversation, Firestore for scenario runs and approval records, and Cloud Storage when downloadable artifacts are needed. Keep the server adapter replaceable between Next.js and a thin FastAPI service on Cloud Run. Trace requests, delegation, tool calls and BigQuery jobs with OpenTelemetry and Cloud Trace. Correlate structured Cloud Logging entries with run and request IDs. Monitor latency and upstream errors with Cloud Monitoring.

## Code and configuration handoff

Document responsibilities at the definition site. For each agent, describe when Atlas delegates to it, which tools it can call and the result it returns. For each tool, document input units, evidence provenance, side effects, retry behavior and missing-data handling. For each setting, give its purpose, default or required status, valid values and a safe example. Explain domain decisions such as why incomplete coverage keeps a tablet kit conditional.

Verify the $2M to $1.4M replay through chat and the budget control, including a disconnected stream, an empty funded cohort and an upstream failure. Check that the two inputs produce the same allocation, earlier runs remain readable, and the memo, audit and trace refer to the selected run. See the [project handoff](project/README.md) for team ownership and the [team implementation playbook](docs/careatlas-team-playbook.html) for the demo criteria.

## Technical documentation

Use Context7 when a task asks about a library, framework, SDK, API, CLI or cloud service. Resolve the library ID first unless the user supplies an exact ID, then query the best matching source with the full question. Skip the lookup for general programming, routine refactoring, scripts written from scratch, business-logic debugging and code review.

## Design System

Read [DESIGN.md](DESIGN.md) before visual or UI work: it defines the fonts, colors, spacing, and aesthetic direction. Ask the user before departing from it. When reviewing or QA-ing UI, flag code that doesn't match DESIGN.md.
