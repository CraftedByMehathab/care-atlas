# Run the CareAtlas backend

Use the scenario scripts to talk to Atlas on Google Agent Runtime, see which tools it calls, and download its private output files. Each scenario opens one managed session. Multiple prompts in the same scenario share that session, including follow-up budget edits. [CareAtlas architecture](architecture.md)

## Set up access

From the repository root, install the Python dependencies with `uv` and authenticate with the Google Cloud CLI.

```bash
uv venv --python 3.13 agent/.venv
uv pip install --python agent/.venv/bin/python -r agent/requirements-dev.txt
gcloud auth application-default login
```

Add the following keys to the ignored root `.env`, based on the [root example](../.env.example). Use the values in the [development deployment table](../agent/README.md#development-environment) if you have access to the team's project. Keep the Cloud Storage bucket name without the `gs://` prefix.

```dotenv
GOOGLE_CLOUD_PROJECT=your-google-cloud-project-id
CAREATLAS_RUNTIME_RESOURCE=projects/your-google-cloud-project-id/locations/us-central1/reasoningEngines/your-resource-id
CAREATLAS_ARTIFACT_BUCKET=your-private-artifact-bucket
CAREATLAS_FIRESTORE_DATABASE=careatlas-dev
```

Your Google identity needs permission to invoke the runtime and read the configured Firestore manifests and bucket objects. For the Evaluation demo it also needs approval artifact write access. If your team supplies an external credentials configuration, set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path outside the repo. The runtime uses its own service account for Gemini and BigQuery.

## Run and inspect a scenario

```bash
bash scripts/run-scenario.sh --list
bash scripts/run-scenario.sh --dry-run discovery
bash scripts/run-scenario.sh discovery
```

The dry run prints the Markdown prompt and validates the scenario headings. The hosted run prints the managed session ID, tool starts, Atlas's answer and the path to a fresh directory under `.careatlas/scenarios/`.

| File | How to use it |
|---|---|
| `transcript.md` | Review the prompts, responses and any explicit approval reference in turn order. |
| `run.json` | Find the runtime, user and session IDs, completed steps, status, and downloaded artifact paths with checksums. |
| `artifacts/` | Open verified Discovery and Allocation JSON, the PDF chart or the CSV, depending on the scenario. Use the manifest to identify each file. |

The Discovery scenario looks up Mississippi tract `28011950100`. Check the cited **85.7% observed routine checkup rate in 2023** and the Discovery artifact in the output. The JSON records the selected tract, evidence sources and snapshot ID. For a proposal, follow its allocation URI to the saved budget and its Discovery URI to the evidence. The CSV includes that provenance alongside the line items.

## Run the other flows

```bash
bash scripts/run-scenario.sh budget-revision
bash scripts/run-scenario.sh proposal
bash scripts/run-scenario.sh evaluation --approve-demo
```

- **Budget revision** compares $2M and $1.4M in one session. Check that the saved allocations share the same Discovery reference and that each run's spending plus balance matches its own budget.
- **Proposal** writes a cited draft, PDF and CSV. Compare the exports with the same saved allocation.
- **Evaluation** runs Discovery, Allocation and Proposal as separate turns in one session. It explicitly approves that draft and asks the specialist for a simulated 90-day scorecard. The fixture counts 30 of 50 households as active, or 60% against an 80% target. The healthcare outcome remains pending.

Run several scenarios in sequence with `bash scripts/run-scenarios.sh discovery budget-revision proposal`. The batch runner opens a fresh session per scenario and stops on the first error. Use `--env-file PATH` with the single-scenario runner for an alternate configuration. To add or edit prompts, use the [scenario format and runner reference](../scripts/README.md#write-a-scenario).

## Demo the checkup-gap-to-grant calculation

Tell the judges that CareAtlas explains a tract's routine-checkup gap and runs a reproducible calculation to decide what the grant can fund. BigQuery ML supplies signed contributions to the prediction. The allocator applies the budget and eligibility rules in Python. The proposal records the evidence and the decision together.

1. In the [Track 2 planner](../agent/README.md#live-cloud-run-service-care-atlas-ms-track2), ask “For Bolivar County tract `28011950100`, run the live BigQuery ML explanation. Show the model, the three signed drivers, and the distance to the nearest safety-net facility.”
2. Run `bash scripts/run-scenario.sh proposal` to show that tract's saved evidence, allocation and exports in Atlas. The current Atlas deployment reads the team's materialized predictions. The Track 2 planner runs the live explanation.
3. Walk through the worked result. For a **$1.4M** demo budget, **471** modeled broadband-serviceable locations at **$2,500** each cost **$1,177,500**, leaving **$222,500**. The **103** tablet kits are a conditional upper bound from the smaller of the ACS cellular-only and device-gap counts. Joint household eligibility and usable coverage still need verification.

Describe the CDC PLACES checkup figure as a tract-level estimate. The signed drivers explain the model's prediction. Estimating how many extra checkups the grant would cause would require follow-up outcome data and a suitable evaluation design. [CDC PLACES methodology](https://www.cdc.gov/places/methodology/index.html) · [BigQuery ML local explainability](https://cloud.google.com/bigquery/docs/xai-overview)

## Troubleshooting and local checks

- **Access denied** Check the project, runtime region, bucket and database in `.env`, then verify your Application Default Credentials and access to those resources. A successful agent invocation and an artifact download require separate permissions.
- **Gemini `429 RESOURCE_EXHAUSTED`** Run scenarios one at a time and retry after the throughput limit clears. If it persists, have the project's operator check the Google Cloud usage tier and available throughput. [Google Cloud throttling guidance](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/standard-paygo)
- **Timeout or missing artifact** Check the last printed tool, `transcript.md` and `run.json` in the output directory. The runner exits with an error and preserves files it already downloaded. The default deadline is 240 seconds per turn. Set `CAREATLAS_SCENARIO_TIMEOUT_SEC` to a larger positive value in `.env` if the model is still making progress. Retrying a scenario opens a new session.
- **Backend changes** Run `PYTHONPATH=agent agent/.venv/bin/python -m pytest -q agent/tests`. For a local ADK session or a deployment update, follow the [agent README](../agent/README.md).
