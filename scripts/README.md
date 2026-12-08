# CareAtlas scripts

Run the named scenarios against the deployed Atlas backend on Google Agent Runtime. Each run opens one managed session, shows specialist calls and Atlas answers, and downloads verified artifact files.

Start with the [backend run guide](../docs/run-guide.md) for a walkthrough of setup, expected outputs and troubleshooting.

## Configure access

Install the agent's development dependencies from the repository root.

```bash
uv venv --python 3.13 agent/.venv
uv pip install --python agent/.venv/bin/python -r agent/requirements-dev.txt
gcloud auth application-default login
```

Add the following settings to the ignored root `.env`. Use the coordinates of a deployment you can access. The current development values are in the [agent deployment guide](../agent/README.md#development-environment).

```dotenv
GOOGLE_CLOUD_PROJECT=your-google-cloud-project-id
CAREATLAS_RUNTIME_RESOURCE=projects/your-google-cloud-project-id/locations/us-central1/reasoningEngines/your-resource-id
CAREATLAS_ARTIFACT_BUCKET=your-private-artifact-bucket
CAREATLAS_FIRESTORE_DATABASE=careatlas-dev
```

The caller needs permission to invoke the Agent Runtime and to read the artifact bucket and database. Use Application Default Credentials. To use an approved external credentials configuration, set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path in `.env`. Keep credentials files outside the repository. The approval scenario also requires an authorized operator with write access to the artifact store.

Exported settings override `.env`. Use `--env-file PATH` with the single-scenario runner to read a different file. The optional `CAREATLAS_SCENARIO_TIMEOUT_SEC` defaults to 240 seconds per turn. Set `CAREATLAS_SCENARIO_OUTPUT_DIR` to write files outside the ignored `.careatlas/scenarios/` directory. Set `CAREATLAS_PYTHON` in the shell to override the Python interpreter.

## Run a scenario

```bash
bash scripts/run-scenario.sh --list
bash scripts/run-scenario.sh --dry-run budget-revision
bash scripts/run-scenario.sh discovery
bash scripts/run-scenario.sh budget-revision
bash scripts/run-scenario.sh proposal
bash scripts/run-scenario.sh evaluation --approve-demo
bash scripts/run-scenarios.sh discovery budget-revision proposal
```

| Scenario | What it checks |
|---|---|
| [`discovery`](scenarios/discovery.md) | Observed checkup evidence for a covered Mississippi tract, source and Discovery artifact |
| [`budget-revision`](scenarios/budget-revision.md) | The $2M and $1.4M allocations in the same session, retaining the earlier allocation and using the same evidence |
| [`proposal`](scenarios/proposal.md) | An allocation, its proposal and the private PDF and CSV exports |
| [`evaluation`](scenarios/evaluation.md) | An explicit demo approval and the labeled simulated 90-day scorecard for backend verification |

The runner prints the runtime, managed session ID, each prompt, tool starts and Atlas's answer. It writes `transcript.md`, a `run.json` manifest and downloaded files under `artifacts/` in a fresh output directory. A missing required artifact, failed turn or timeout exits nonzero and preserves completed steps. Retrying a command opens a new session. The batch runner validates all names before opening the first session and stops on failure.

## Write a scenario

Create `scripts/scenarios/<name>.md` with a title and one `## Prompt` section per turn. Text under a prompt heading goes to Atlas. Add expected artifact kinds to the heading, for example `## Prompt (allocation, proposal)`. Each expected kind must appear among the newly downloaded artifacts for that turn.

For an approval scenario, put `## Approve demo proposal` after a prompt that expects a `proposal`. Pass `--approve-demo` to authorize that operation. Use `{{approval_uri}}` in a subsequent prompt to hand the resulting approval to Evaluation. Markdown sections do not execute shell commands.

## Load the challenge dataset

[`load.sh`](load.sh) is the headless alternative to the [load and explore notebook](../notebooks/c_telehealth_01_load_explore.ipynb). It builds and validates the five starter BigQuery tables from GeoParquet. It is independent of the scenario runner.

```bash
bash scripts/load.sh --list
bash scripts/load.sh --help
bash scripts/load.sh MS
```

The loader accepts `MS`, `AL`, `GA`, `TX`, `CA` and `NY`. It uses Cloud Storage snapshots when `A4I_SNAPSHOT_BUCKET` is configured and the checked-in `data/*.parquet` files otherwise. Each load replaces destination tables. Coordinate the project, dataset and state before running it against shared data. A partially completed load may leave tables from different runs.
