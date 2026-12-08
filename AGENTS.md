# CareAtlas agent development guide

Start each feature with the [team implementation playbook](docs/careatlas-team-playbook.html). It is the project blueprint for CareAtlas scope, team handoffs, data rules and release criteria. CareAtlas helps a Mississippi broadband grants manager choose between wireline subsidies and cellular tablet kits across the 65 covered tracts.

## Product flow

CareAtlas has four steps. Use these names in code, UI and docs.

1. **Discover**: find the areas that need funding. Evidence ranks and explains tracts.
2. **Proposal**: Atlas proposes a funding split for the budget. Allocation saves the first run.
3. **Adjust**: the planner changes amounts across areas in chat or with the budget control. Both call the same allocation operation, and each accepted edit saves a new run.
4. **Evaluate**: each change refreshes the projected reports for the selected run: estimated reach, spending split, equity audit and board memo. Label projections as estimates.

The Proposal step means Atlas's funding proposal. The Proposal specialist writes the board memo shown in Evaluate. Tracking results after approval is out of scope.

## Responsibilities

- Atlas is the planner's contact. It reads the selected scenario, run and tract, delegates bounded tasks, and presents one answer. Atlas, Evidence, Allocation, Equity and Proposal are Python ADK agents hosted on Google Agent Runtime. Use Gemini on Google Cloud. A shared deployment is the proposed starting point.
- Evidence uses the managed BigQuery MCP for a real evidence lookup and a custom, parameterized BigQuery ML tool for live `ML.EXPLAIN_PREDICT`. Return the model and snapshot IDs, source references and up to three signed drivers per tract. Confirm the model and explanation SQL with the data owner.
- Allocation calls deterministic code for eligibility, stable ranking, integer-cent arithmetic and hard caps. Chat and direct budget edits call the same operation. Keep unverified coverage conditional and store a fresh run for each accepted edit.
- Equity calculates shares and percentage-point differences after allocation using the funded cohort and covered Mississippi sample. Keep audit demographics out of predictors and ranking. Return the denominator and explain unavailable results.
- Proposal builds a cited board memo for Evaluate from a single saved allocation and audit. Only an explicit user action freezes the memo version and its run. Projected figures in the memo come from code and carry an estimate label.

## Application and operations

The Next.js workspace consumes the [proposed v1 contract](docs/frontend-backend-contract.md). Keep authentication, cloud credentials and ADK tool calls server-side. Stream Atlas text and specialist progress through the application API. A saved-run event lets the UI fetch authoritative rows and totals. Use the contract's retry rules to avoid a second allocation after a disconnect. For frontend work, follow the [frontend agent guide](frontend/AGENTS.md) and its spec, plan and status docs.

Use Google Cloud for hosted services and resources. The proposed stack uses managed sessions for conversation, Firestore for scenario runs and approval records, and Cloud Storage when downloadable artifacts are needed. Keep the server adapter replaceable between Next.js and a thin FastAPI service on Cloud Run. Trace requests, delegation, tool calls and BigQuery jobs with OpenTelemetry and Cloud Trace. Correlate structured Cloud Logging entries with run and request IDs. Monitor latency and upstream errors with Cloud Monitoring.

## Code and configuration handoff

Document responsibilities at the definition site. For each agent, describe when Atlas delegates to it, which tools it can call and the result it returns. For each tool, document input units, evidence provenance, side effects, retry behavior and missing-data handling. For each setting, give its purpose, default or required status, valid values and a safe example. Explain domain decisions such as why incomplete coverage keeps a tablet kit conditional.

Verify the $2M to $1.4M replay through chat and the budget control, including a disconnected stream, an empty funded cohort and an upstream failure. Check that the two inputs produce the same allocation, earlier runs remain readable, and the memo, audit and trace refer to the selected run. See the [project handoff](project/README.md) for team ownership and the [team implementation playbook](docs/careatlas-team-playbook.html) for the demo criteria.

## Technical documentation

Use Context7 when a task asks about a library, framework, SDK, API, CLI or cloud service. Resolve the library ID first unless the user supplies an exact ID, then query the best matching source with the full question. Skip the lookup for general programming, routine refactoring, scripts written from scratch, business-logic debugging and code review.
