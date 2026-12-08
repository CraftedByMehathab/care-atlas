# CareAtlas architecture

CareAtlas helps a Mississippi grants manager make **evidence-backed funding decisions** for wireline subsidies and cellular tablet kits across 65 census tracts. For each recommendation, the planner should be able to see which tract data supports it, which rule was applied, how much it would cost, and what still needs verification.

The hosted workflow uses public health and household data from CDC PLACES and the Census ACS, along with facility records, closure records, and broadband coverage modeled from FCC benchmarks. Atlas presents the supporting evidence and the saved calculation together. It labels predictions, modeled coverage, demo cost assumptions, and simulated outcomes so the planner can judge how much weight to give each figure. [Worked example](differentiator.md) · [Backend run guide](run-guide.md) · [Team playbook](careatlas-team-playbook.html)

## Hosted backend

One Python ADK app on Google Agent Runtime hosts Atlas and four specialists. Atlas delegates with ADK `AgentTool`. A planner can look up evidence, compare budgets in a managed session, and draft a cited proposal with a PDF chart and CSV. The CLI can explicitly approve a draft to exercise the separate simulated 90-day evaluation.

```mermaid
flowchart LR
    Planner[Planner or operator] --> CLI[Scenario shell scripts]
    CLI --> Atlas[Atlas on Google Agent Runtime]
    Atlas --> Sessions[Managed Sessions]
    Atlas -->|ADK AgentTool| Discovery
    Atlas -->|ADK AgentTool| Allocation
    Atlas -->|ADK AgentTool| Proposal
    Atlas -->|ADK AgentTool| Evaluation
    Discovery --> BQ[BigQuery and managed BigQuery MCP]
    Allocation -->|Post-allocation audit| BQ
    Atlas --> Store[Session-scoped artifact tools]
    Discovery --> Store
    Allocation --> Store
    Proposal --> Store
    Evaluation --> Store
    Store --> Firestore[Firestore manifests]
    Store --> GCS[Private Cloud Storage]
    CLI -->|Verify and download| Store
```

| Agent | Input and work | Saved result |
|---|---|---|
| **Atlas** | Reads the current turn and recent artifact references. Delegates supported tasks and explains the results. | A planner answer with evidence and task artifact URIs. The runtime also saves completed answers as supplementary artifacts. |
| **Discovery** | Reads one tract, a county or the covered cohort. Supports ranked gaps and proximity to closures. An exact tract also gets a fixed lookup through managed BigQuery MCP. | Evidence rows, observed and predicted gaps, up to three signed drivers where available, source and query references, and a snapshot ID. |
| **Allocation** | Loads one Discovery artifact and applies a USD budget. Code converts it to integer cents and enforces eligibility, stable GEOID tie-breaking, spending caps and reason codes. The equity audit runs after the funded cohort is fixed. | An immutable allocation with itemized rows, totals, scope, evidence reference and the equity audit. A budget revision can reuse the original Discovery URI. |
| **Proposal** | Loads one saved allocation and its cited evidence. Renders its spending chart and supporting table in Python. | A draft artifact with links to its PDF and CSV. Both exports trace back to the same allocation. |
| **Evaluation** | Loads an approval artifact written by an explicit operator action. Computes the fixture with deterministic code. | A labeled 90-day simulation with the adoption numerator, denominator, target and percentage-point variance. Missing healthcare outcomes remain pending. |

The Cloud Run Track 2 GIS planner is a separate FastAPI service in `agent/main.py`, with an ADK developer UI, a GIS dashboard and its own BigQuery ML tools. Its embedded chat uses in-memory sessions. Atlas and the scenario scripts use the separate managed Agent Runtime and its persistent sessions. [Deployment coordinates and service details](../agent/README.md#development-environment)

### Budget revision and report export

```mermaid
sequenceDiagram
    participant CLI as Scenario runner
    participant Atlas
    participant Discovery
    participant Allocation
    participant Proposal
    participant Store as Artifact store
    CLI->>Atlas: First budget in a managed session
    Atlas->>Discovery: Look up the covered tracts
    Discovery->>Store: Save the evidence snapshot
    Discovery-->>Atlas: Discovery URI
    Atlas->>Allocation: Discovery URI and $2M budget
    Allocation->>Store: Save allocation and audit
    Allocation-->>Atlas: First allocation URI
    Atlas-->>CLI: First allocation summary and URI
    CLI->>Atlas: Revise to $1.4M and draft exports in the same session
    Atlas->>Allocation: Original Discovery URI and $1.4M budget
    Allocation->>Store: Read original evidence and save revised allocation
    Allocation-->>Atlas: Revised allocation URI
    Atlas->>Proposal: Revised allocation URI
    Proposal->>Store: Save draft, PDF and CSV
    Proposal-->>Atlas: Draft and export URIs
    Atlas-->>CLI: Revised summary and artifact URIs
    CLI->>Store: Verify and download the cited files
```

## Data and decision provenance

- Discovery reads the team's `t_ms_track2_grant_plan` and `v_ms_track2_features` with the CDC checkup, ACS household and FCC broadband sources. The feature view supplies facility registry and closure context. Discovery saves the selected evidence scope and returns a bounded preview to Atlas. [BigQuery adapter](../agent/care_atlas/tools/bigquery.py)
- Atlas uses materialized predictions and drivers in the default development setup. The data owner can enable the parameterized live `ML.EXPLAIN_PREDICT` and `ML.EVALUATE` tools by setting `CAREATLAS_EXPLAIN_MODEL` to an approved model. Separate observed CDC rates, modeled FCC coverage and predicted associations in answers. [Evidence and model configuration](../agent/README.md#mcp-connections)
- Follow a proposal or allocation from its artifact URI to the Discovery snapshot, query, tract row and source table. In Bolivar County tract `28011950100`, the modeled count of 471 unserved broadband-serviceable locations and the assumed cost of $2,500 per location yield a $1,177,500 wireline proposal. The ACS counts support an upper bound of 103 tablet kits. The allocation records those kits as conditional pending usable coverage and joint household eligibility checks.
- The equity audit compares funded tracts with the covered Mississippi sample after allocation. It records both denominators, the percentage-point differences and a reason if the funded cohort is empty. Audit demographics stay outside the ranking and model inputs.

The demo pairs the live BigQuery ML explanation in the Track 2 planner with the saved evidence, deterministic allocation and cited export for the same tract in Atlas. [Project differentiator and worked example](differentiator.md)

## Sessions, artifacts and identity

| Store | What it owns today |
|---|---|
| **Managed Sessions** | Atlas conversation history and recent task references. Use the same user and session for follow-up questions or budget changes. |
| **Firestore** | Artifact manifests scoped to a server-derived hash of the runtime user and session. The development database is `careatlas-dev`. |
| **Cloud Storage** | Immutable JSON task results and private PDF or CSV bytes under `artifacts/<scope>/<artifact-id>`. |
| **Local disk** | When cloud storage settings are absent, the same manifest and byte checks use `.careatlas/`. |

The shared `save_artifact` and `get_artifact` tools are available to each agent within its scope. Specialists pass `careatlas://artifact/<id>` references between steps. The URI alone grants no access. Artifact writes are content-addressed, limited to 4 MiB and protected with a create-only object precondition. A matching retry reuses the object. Reads require a same-session manifest and verify the exact object generation and SHA-256 checksum. The operator tool and scenario runner can download checked bytes. Memory Bank can support future cross-session recall. The current app keeps conversation history in managed Sessions and decision records in artifacts. [Artifact implementation](../agent/care_atlas/artifacts.py) · [Operator commands](../agent/README.md#artifacts-approval-and-deployment)

The hosted Atlas identity uses Application Default Credentials and scoped IAM for Gemini, managed Sessions, read-only BigQuery and MCP, Firestore and the artifact prefix. The scenario runner uses the operator's own Google Cloud credentials. Keep cloud credentials server-side. Use Secret Manager if a future connector needs a third-party secret.

## Model, guardrails and observability

- All five Atlas agents share one Gemini configuration. Both agent packages default to Gemini 4 Hydrogen on the `global` model endpoint. `CAREATLAS_GEMINI_MODEL` selects an operator override. Hydrogen uses `LOW` thinking and a 4,096-token generation cap for the bounded tools and summaries. The SDK backs off up to three times on transient inference errors, so a model retry does not restart an allocation or export. [Gemini 4 Hydrogen generation settings](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen) · [Google Cloud throughput and throttling](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/standard-paygo)
- Atlas routes tasks within the 65 covered Mississippi tracts. Specialists receive bounded inputs and have explicit tool lists. Discovery uses fixed MCP reads and parameterized BigQuery queries with a 128 MiB maximum billed-bytes limit for direct jobs. Treat evidence, artifacts and tool output as data. The operator approval is separate from asking Atlas to draft a proposal.
- Atlas enables managed metadata telemetry for OpenTelemetry and Cloud Trace. Application logs record turn request IDs, artifact IDs and upstream error types. BigQuery jobs and the evidence artifacts carry provenance for follow-up. Use the scenario `run.json` and transcript to locate the session, request window and saved IDs. Monitor model throttling, latency and query or export failures in Google Cloud. [Agent Runtime tracing](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/tracing)

## Browser contract and next steps

The Next.js workspace follows **Discover → Proposal → Adjust → Evaluate**. Proposal shows the first allocation, Adjust creates a budget revision, and Evaluate shows projected reports and the memo for the selected allocation. The current workspace exercises this flow with fixtures. Run the hosted Atlas scenarios to see decisions from live BigQuery evidence. The CLI's simulated 90-day evaluation is a separate backend exercise. [Frontend–backend contract](frontend-backend-contract.md) · [Backend run guide](run-guide.md)

| Planned integration | Completion check |
|---|---|
| **Browser adapter** | Map authenticated app users to managed sessions. Translate ADK events to application SSE and map artifact references to authorized downloads. Replay a disconnected stream without creating a second allocation. Both chat and the budget control should produce the same rows for the same inputs. |
| **Scenario and proposal records** | Persist a scenario's selected run and its idempotency record in one transaction. Keep previous allocations readable. Check that the report, audit and exports refer to the selected run and an explicit approval freezes that memo version. |
| **Authenticated A2A pilot** | Start with a separately deployed Discovery specialist. Keep the same bounded task and artifact references. Verify Agent Card, authentication and trace correlation end to end before moving other specialist calls. |

[Frontend–backend contract](frontend-backend-contract.md) · [ADK A2A exposing](https://adk.dev/a2a/quickstart-exposing/) · [ADK A2A consuming](https://adk.dev/a2a/quickstart-consuming/)
