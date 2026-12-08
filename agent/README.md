# CareAtlas agent

Atlas runs Discovery, Allocation, Proposal and Evaluation as ADK specialist tools. They exchange session-scoped `careatlas://artifact/…` references. A budget revision can reuse the earlier Discovery artifact and leaves the previous allocation available for comparison.

The first deployment uses the shared Agent Runtime adapter with managed ADK sessions. Authenticated A2A remains the target for independently deployed specialists. The frontend application API and its event contract are a separate integration milestone. [CareAtlas architecture](../docs/architecture.md) · [Frontend–backend contract](../docs/frontend-backend-contract.md)

We built the on-ramp: empirical CDC PLACES routine checkup surveillance, American Community Survey household internet and device counts, modeled FCC Broadband Data Collection location tiers, organizational CMS NPPES clinic registries and ten-year rural closure logs, and a validation suite that checks every table before you start. We did not build the vehicle. The design decisions in your agent are what you will be judged on.

## Local ADK development setup

Run these commands from the repository root with `uv` installed.

```bash
uv tool install 'google-agents-cli==1.17.0'
uv venv --python 3.13 agent/.venv
uv pip install --python agent/.venv/bin/python -r agent/requirements-runtime.txt
agents-cli --version
agent/.venv/bin/adk --version
```

Copy `agent/care_atlas/.env.example` to `agent/care_atlas/.env` and set `GOOGLE_CLOUD_PROJECT` to the team's authorized development project. The app uses Application Default Credentials for Gemini and BigQuery. Run `gcloud auth application-default login` if you need local credentials. Atlas and its specialists default to `gemini-4-hydrogen` in `global` and use the `a4i_telehealth` BigQuery dataset in the configured project. If an existing `.env` pins a previous model, update or remove `CAREATLAS_GEMINI_MODEL` to use Hydrogen. [Google Cloud application credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc) · [Gemini 4 Hydrogen availability](https://docs.cloud.google.com/gemini/platform/models/gemini/4-hydrogen)

Run one turn with in-memory sessions from the repository root.

```bash
agent/.venv/bin/adk run agent/care_atlas --in_memory --timeout 240s \
  'What was the observed routine checkup rate and gap for Mississippi census tract 28011950100? Include the year and source.'
```

The starter Bolivar County tract reports 85.7% routine checkups in 2023, compared with the 83.61% Mississippi benchmark. Its observed gap is −2.09 percentage points. Start an interactive session with `agent/.venv/bin/adk run agent/care_atlas` or use `agent/.venv/bin/adk web agent` for the developer UI. Keep the same session to revise an allocation or reopen a report.

## Demo questions

Run the named Markdown scenarios against the hosted agent to stream progress and download private artifacts. [Scenario scripts](../scripts/README.md)

- Which covered Mississippi tracts have the highest predicted routine checkup gap, and what are their signed drivers?
- Which covered tracts are within 25 km of a historical facility closure? Show the nearest examples and cite the source.
- Allocate $2 million across the covered tracts. Explain the budget, the funded projects and the equity audit.
- Reduce the budget to $1.4 million using the same evidence. Draft a board proposal with a PDF budget chart and a CSV.
- Why is the proposed tablet quantity conditional? Show the ACS device and connectivity inputs for the tract and the coverage verification still needed.
- In the backend verification scenario, show the simulated 90-day evaluation for this approval URI. Supply the approval created by an authorized operator. The browser's Evaluate step shows projected reports for the selected allocation.

The wider challenge README includes kiosks, mobile care and additional field verification. CareAtlas's Track 2 allocation supports modeled wireline subsidies and conditional tablet kits. It uses $2,500 per wireline serviceable location and $500 per tablet kit as provisional demo unit costs. The first ranking weights the gap signal at 70% and the modeled unserved BSL share at 30%. It spends in ranked order with a GEOID tie-break and preserves the hard budget cap. Broadband serviceable locations do not estimate households.

## Backend layout

| Path | Responsibility |
|---|---|
| `agent/care_atlas/agent.py` | ADK entry point and Atlas delegation |
| `agent/care_atlas/specialists.py` | Discovery, Allocation, Proposal and Evaluation tool contracts |
| `agent/care_atlas/tools/bigquery_mcp.py` | Managed MCP request, evidence parsing and failure handling |
| `agent/care_atlas/tools/bigquery.py` | Parameterized, capped reads of live evidence, audit and configured model |
| `agent/care_atlas/artifacts.py` | Session-scoped artifact I/O, Cloud Storage and Firestore manifests, local disk fallback |
| `agent/care_atlas/planning.py` and `reporting.py` | Allocation and evaluation arithmetic, report and chart rendering |
| `agent/care_atlas/config.py` | Cloud project, Gemini and dataset settings |
| `frontend/` | Next.js workspace owned by the frontend team |

## MCP connections

Codex discovers the seven Google Agents CLI 1.17.0 coding skills under `.agents/skills`. [Agents CLI source](https://github.com/google/agents-cli)

Open the repository as a trusted Codex project with `uvx` on `PATH` to load the `adk-docs` development MCP from `.codex/config.toml`. Run `codex mcp get adk-docs` from the repository root to check the configuration. [ADK documentation index](https://adk.dev/llms.txt)

Google's Developer Knowledge MCP can also search Google Cloud documentation using Application Default Credentials and the development project as its quota project. Configure that connection in the coding client that uses it. [Developer Knowledge MCP authentication](https://developers.google.com/knowledge/mcp-sdk#authenticate_with_application_default_credentials)

Discovery uses the managed BigQuery MCP at runtime with a fixed read-only query for one tract. The cohort query uses `t_ms_track2_grant_plan` and `v_ms_track2_features` with the source CDC, ACS and FCC tables. The feature view supplies facility and closure context. The calling identity needs `mcp.tools.call`, `bigquery.jobs.create` in the query project and read access to the approved dataset. [BigQuery MCP IAM and authentication](https://docs.cloud.google.com/bigquery/docs/use-bigquery-mcp)

Discovery labels the team's materialized predictions separately from observed CDC data. `CAREATLAS_EXPLAIN_MODEL` enables the parameterized `ML.EXPLAIN_PREDICT` and `ML.EVALUATE` tools when the data owner verifies the model and features. A missing model setting returns an explicit unavailable result for live explanation and model accuracy.

## Artifacts, approval and deployment

For local runs, artifacts live under `.careatlas/`. Set `CAREATLAS_ARTIFACT_BUCKET` and `CAREATLAS_FIRESTORE_DATABASE` together for the private cloud implementation. All stored artifacts use immutable object IDs and content checksums. Use the actual ADK user and session IDs to download an export or explicitly approve a proposal. The operator command is for trusted backend operators holding the application identity. Neither it nor the Agent Runtime SDK identifies untrusted browser users on its own.

```bash
PYTHONPATH=agent agent/.venv/bin/python -m care_atlas.operator \
  --user "$PLANNER_ID" --session "$SESSION_ID" download "$PDF_URI" proposal.pdf
PYTHONPATH=agent agent/.venv/bin/python -m care_atlas.operator \
  --user "$PLANNER_ID" --session "$SESSION_ID" approve "$PROPOSAL_URI"
```

Install `agent/requirements-dev.txt` for verification and deployment. `agent/.venv/bin/python agent/deploy.py` validates serialization locally. For an approved deployment with the regional bucket and database ready, run `agent/.venv/bin/python agent/deploy.py --service-account "$RUNTIME_SA" --apply`. Use `--resource` when updating an existing deployment. Agent Runtime keeps the conversation history. Firestore holds artifact manifests and Cloud Storage holds bytes. Hosted metadata tracing uses OpenTelemetry and Cloud Trace. The dev runtime invokes Google services through IAM and Application Default Credentials. Store third-party secrets in Secret Manager if a later connector needs them. [Agent Runtime deployment](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/deploy-an-agent) · [Agent Runtime tracing](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/tracing)

Use the same managed Session ID to resume a conversation and recover the previous task references. Memory Bank is for cross-session recall. The app supplies no memory generation callback or retrieval tool, so saved runs, approvals and exports remain authoritative in the artifact store. [Agent Runtime Sessions](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/sessions) · [Memory Bank with ADK](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/memory-bank/use-with-adk)

Run `PYTHONPATH=agent agent/.venv/bin/python -m pytest -q agent/tests` for deterministic allocation, budget, artifact and report coverage. With the hosted bucket and database settings, `agent/.venv/bin/python agent/smoke_runtime.py "$RUNTIME_RESOURCE"` verifies two streamed turns in one managed session and reads their private exports.

### Development environment

| Resource | Current setting |
|---|---|
| Deployment | `careatlas-dev` in `us-central1`, resource `projects/566273655859/locations/us-central1/reasoningEngines/7600177039542321152` |
| Evidence | `a4i_telehealth` in `US`. Discovery uses read-only SQL and fixed MCP queries. |
| Model | Gemini 4 Hydrogen on `global`, with `LOW` thinking for tool routing and summarization. The optional live BQML model setting is empty in this deployment. |
| Artifact bytes | `gs://qwiklabs-gcp-00-1216275f54af-careatlas-dev`, with public access prevention and uniform bucket-level access |
| Artifact manifests | Firestore Native database `careatlas-dev` in `us-central1` |
| Runtime identity | `careatlas-runtime@qwiklabs-gcp-00-1216275f54af.iam.gserviceaccount.com` |

The runtime identity has a custom Gemini prediction permission, `roles/aiplatform.sessionUser`, `roles/bigquery.jobUser`, dataset-scoped `roles/bigquery.dataViewer` and `roles/mcp.toolUser`. Its `roles/datastore.user` binding applies only to `careatlas-dev`. Storage Object Creator and Object Viewer are conditioned on the `artifacts/` object prefix. The deployment operator stages the package separately under `deployment/`. The development deployment permits at most one instance and can scale to zero.

Telemetry uses the Telemetry API and the runtime's write-only `roles/telemetry.writer` grant. The deployment turns on managed metadata telemetry and omits the legacy flag that enables message content in ADK spans. [Agent Runtime tracing](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/tracing)

## What has to be true of what you build here

- **An ADK agent**, in Python.
- **At least one tool you built yourself.** A Python function tool or one you defined in MCP Toolbox both count. Your custom tool should invoke `ML.EXPLAIN_PREDICT` (or `ML.PREDICT` paired with attribution logic) against the BigQuery ML model your data lane trains, and translate per-tract barrier attributions into concrete resource allocations (wireline subsidies, cellular tablet kits, community telehealth kiosks, or mobile clinic vans). Consuming only prebuilt generic tools and calling that your design does not count.
- **At least one Google-managed MCP server, consumed.** Do not author your own from scratch. Use BigQuery's built-in MCP server or the [MCP Toolbox for Databases](https://github.com/googleapis/mcp-toolbox).
- **Deployed to Google Cloud.** The team's selected host for all agents is Google Agent Runtime.
- **Your required differentiator: BigQuery ML.** Your agent must call a genuine BigQuery ML model (`CREATE MODEL` + `ML.EXPLAIN_PREDICT`) predicting `checkup_gap_pct_pts` without target leakage and without training on `audit_*` demographic columns. Querying historical averages alone does not count.

## The thing worth remembering while you build

The per-feature attributions that come back from `ML.EXPLAIN_PREDICT` are what turn a tract ranking into an intervention a state broadband or rural-health board can defend. Two neighborhoods with the exact same predicted checkup shortfall can need completely different interventions: one has cellular coverage and zero tablets, while the other lost its hospital and has neither wireline broadband nor vehicles ("double-jeopardy offline deserts"). Do not treat explanation as a reporting step at the end. It is the product.

See Section 13 of [`notebooks/c_telehealth_01_load_explore.ipynb`](../notebooks/c_telehealth_01_load_explore.ipynb) for the leakage-free feature view, model DDL, and syntax rules.


---

## Live Cloud Run Service (`care-atlas-ms-track2`)

This deployment uses `agent/main.py` and `agent/requirements.txt`. The named scenario scripts use the Agent Runtime deployment above and its separate dependency file.

- **Region and project** `us-east1`, `qwiklabs-gcp-00-1216275f54af`.
- **ADK Web UI** [Track 2 planner](https://care-atlas-ms-track2-gkqil37uvq-ue.a.run.app/adk/dev-ui/).
- **Agent package** `agent/ms_grant_planner/` defaults to Gemini 4 Hydrogen on `global` with `LOW` thinking for interactive BigQuery tool use. It uses Google-managed BigQuery MCP and four Mississippi Track 2 BigQuery ML tools. Set `CAREATLAS_GEMINI_MODEL` in the Cloud Run environment to override the model.
- **BigQuery ML DDL:** [`sql/ms_track2_bqml_pipeline.sql`](../sql/ms_track2_bqml_pipeline.sql)
