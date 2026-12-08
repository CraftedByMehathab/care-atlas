# Your agent goes here

This is where the Care Atlas Python ADK agent will live.

Atlas owns the conversation with the Next.js workspace and delegates to Evidence, Allocation, Equity and Proposal specialists. Atlas and its specialists run on Google Agent Runtime. The application API authenticates the caller, streams user-facing events and records explicit demo approvals. Both teams work from the [proposed frontend–backend contract](../docs/frontend-backend-contract.md).

We built the on-ramp: empirical CDC PLACES routine checkup surveillance, American Community Survey household internet and device counts, modeled FCC Broadband Data Collection location tiers, organizational CMS NPPES clinic registries and ten-year rural closure logs, and a validation suite that checks every table before you start. We did not build the vehicle. The design decisions in your agent are what you will be judged on.

## Local ADK development setup

Run these commands from the repository root with `uv` installed.

```bash
uv tool install 'google-agents-cli==1.17.0'
uv venv --python 3.13 agent/.venv
uv pip install --python agent/.venv/bin/python -r agent/requirements.txt
agents-cli --version
agent/.venv/bin/adk --version
```

Codex discovers the seven Google Agents CLI 1.17.0 coding skills under `.agents/skills`. [Agents CLI source](https://github.com/google/agents-cli)

Open the repository as a trusted Codex project with `uvx` on `PATH` to load `adk-docs` from `.codex/config.toml`. Run `codex mcp get adk-docs` from the repository root to check the configuration. The agent's BigQuery MCP integration is a separate runtime requirement described below. [ADK documentation index](https://adk.dev/llms.txt)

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

- **Live Revision:** `care-atlas-ms-track2-00009-qcx` (`us-east1`, project `qwiklabs-gcp-00-1216275f54af`)
- **ADK Web UI:** `https://care-atlas-ms-track2-gkqil37uvq-ue.a.run.app/dev-ui/`
- **Agent Package:** `agent/ms_grant_planner/` (`root_agent`, `gemini-2.5-flash` on Vertex AI + Google-managed BigQuery MCP `https://bigquery.googleapis.com/mcp` + 4 Mississippi Track 2 BigQuery ML tools)
- **BigQuery ML DDL:** [`sql/ms_track2_bqml_pipeline.sql`](../sql/ms_track2_bqml_pipeline.sql)
