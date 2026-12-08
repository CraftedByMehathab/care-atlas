# CareAtlas project handoff

Use the [team implementation playbook](../docs/careatlas-team-playbook.html) as the project blueprint when planning a change. This directory is the team handoff point. Build in the existing component directories.

| Owner | Workspace | Handoff |
|---|---|---|
| Data | [Source data](../data/README.md) and [load and explore notebook](../notebooks/c_telehealth_01_load_explore.ipynb) | Give the agent owner the selected model, input snapshot, parameterized explanation SQL, held-out metrics and two contrasting tract examples. |
| Backend | [Agent workspace](../agent/README.md) | Own Atlas and the specialists, tools, authenticated application operations, saved runs, monitoring and replay tests. Follow the [agent guide](../AGENTS.md). |
| Frontend | [Next.js workspace](../frontend/README.md) | Build against the shared contract and labeled fixtures. Keep selection and budget edits in sync with Atlas, and reload the saved run when streaming reports a successful recalculation. |

The first joint acceptance run follows two contrasting tracts through Discover, Allocate, Equity, Proposal and the simulated Evaluate preview. Record the model ID, snapshot ID, allocation run ID and trace for the live portion.
