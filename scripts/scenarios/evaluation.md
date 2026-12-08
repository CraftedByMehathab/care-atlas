# Simulated evaluation

This flow requires `--approve-demo`. It approves only the draft produced in the fresh demo session.

## Prompt (discovery, allocation, proposal, proposal_pdf, proposal_csv)

Use Discovery for Mississippi tract `28011950100`. Allocate a $1.4 million Track 2 demo budget for that tract and draft a proposal with its PDF and CSV. Return each artifact URI.

## Approve demo proposal

The shell runner records an explicit approval of the saved demo proposal in this session.

## Prompt (evaluation)

Evaluate the explicitly approved demo proposal using approval `{{approval_uri}}`. Show the labeled simulated 90-day adoption result, target, denominator, variance in percentage points, and the pending healthcare outcome. Include the Evaluation artifact URI.
