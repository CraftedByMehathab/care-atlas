# CareAtlas agent development guide

Start each feature with the [team implementation playbook](docs/careatlas-team-playbook.html). It is the project blueprint for CareAtlas scope, team handoffs, data rules and release criteria. CareAtlas helps a Mississippi broadband grants manager choose between wireline subsidies and cellular tablet kits across the 65 covered tracts.

Read the [CareAtlas architecture](docs/architecture.md) when changing agent responsibilities, A2A delegation, artifact tools, deployment or guardrails.

## Responsibilities

- Atlas is the planner's contact. It reads the selected scenario, run and tract, delegates bounded tasks to Discovery, Allocation, Proposal and Evaluation, and presents one answer. Use Python ADK and Gemini on Google Cloud. Use authenticated A2A for the hosted Agent Runtime design and the in-process ADK adapter for local development.
- Discovery extends the local Evidence implementation. It uses the managed BigQuery MCP for a real evidence lookup and a custom, parameterized BigQuery ML tool for live `ML.EXPLAIN_PREDICT`. Return the model and snapshot IDs, source references and up to three signed drivers per tract. Confirm the model and explanation SQL with the data owner.
- Allocation calls deterministic code for eligibility, stable ranking, integer-cent arithmetic and hard caps. Chat and direct budget edits call the same operation. Keep unverified coverage conditional and store a fresh run for each accepted edit.
- Allocation runs the deterministic equity audit after the funded cohort is fixed. It reports shares, percentage-point differences and denominators against the covered Mississippi sample. Keep audit demographics out of predictors and ranking and explain unavailable results.
- Proposal builds a cited draft and export from one saved allocation and audit. Only an explicit user action freezes the proposal version, run, KPI baselines and targets.
- Evaluation calls deterministic tools to compare observations with those frozen targets. Mark simulated observations at the point of use. A revised scenario requires a planner action.

## Application and operations

The Next.js workspace consumes the [proposed v1 contract](docs/frontend-backend-contract.md). Keep authentication, cloud credentials and ADK tool calls server-side. Stream Atlas text and specialist progress through the application API. A saved-run event lets the UI fetch authoritative rows and totals. Use the contract's retry rules to avoid a second allocation after a disconnect.

Use Google Cloud for hosted services and resources. The proposed stack uses managed sessions for conversation, Firestore for scenario runs and approval records, and shared artifact tools backed by private Cloud Storage. Keep the server adapter replaceable between Next.js and a thin FastAPI service on Cloud Run. Trace requests, delegation, tool calls and BigQuery jobs with OpenTelemetry and Cloud Trace. Correlate structured Cloud Logging entries with run and request IDs. Monitor latency and upstream errors with Cloud Monitoring. Get explicit approval before provisioning, changing IAM or deploying.

## Documentation at the definition site

- Every Python module starts with a docstring that explains its purpose and place in the pipeline. Give public classes, methods, functions and models Google-style docstrings. Start with a short summary, then add details and any applicable `Args:`, `Returns:` and `Raises:` sections. Describe non-obvious Pydantic fields where they are declared.
- Agent and tool docs state when to call them, accepted input units, authorization and evidence source, outputs, side effects, limits, retry behavior and missing-data handling. Document the reasoning behind domain decisions, such as why incomplete coverage keeps a tablet kit conditional.
- Storage and deployment docs explain object and session IDs, IAM scope, environments, dependencies, failure handling and whether an operation can be retried. Explain configuration precedence and document each setting's purpose, valid values, default or required status and a safe example. Annotate non-default deployment settings where they are defined.
- Use inline comments for design reasons and constraints a reader cannot infer from the code. Add test module docstrings, use scenario-specific test names, and document fixtures or assertions with non-obvious purpose.
- Update affected docstrings, comments and the relevant repository docs in the same change. Keep the [architecture](docs/architecture.md) and [frontend–backend contract](docs/frontend-backend-contract.md) aligned with the implementation and its stated limits.

## Verification and handoff

Use the [named backend scenarios](scripts/README.md) to verify the $2M to $1.4M replay and artifact lineage in one hosted session. When implementing the browser adapter, verify the equivalent direct budget edit, a disconnected stream, an empty funded cohort and an upstream failure. Check that the two inputs produce the same allocation, earlier runs remain readable, and the memo, audit and trace refer to the selected run. See the [team implementation playbook](docs/careatlas-team-playbook.html) for team ownership and demo criteria.

## Technical documentation

Use Context7 when a task asks about a library, framework, SDK, API, CLI or cloud service. Resolve the library ID first unless the user supplies an exact ID, then query the best matching source with the full question. Skip the lookup for general programming, routine refactoring, scripts written from scratch, business-logic debugging and code review.
