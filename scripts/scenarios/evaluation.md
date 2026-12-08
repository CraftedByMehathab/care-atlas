# Simulated evaluation

This flow requires `--approve-demo`. It approves only the draft produced in the fresh demo session.

## Prompt (discovery)

Use Discovery for Mississippi tract `28011950100`. Return the observed checkup rate and Discovery artifact URI.

## Prompt (allocation)

Use the exact Discovery artifact from the previous turn to allocate a $1.4 million Track 2 demo budget for that tract. Return the Allocation artifact URI.

## Prompt (proposal, proposal_pdf, proposal_csv)

Draft a board proposal from the Allocation artifact in the previous turn. Return the draft, PDF and CSV artifact URIs.

## Approve demo proposal

The shell runner records an explicit approval of the saved demo proposal in this session.

## Prompt (evaluation)

Evaluate the explicitly approved demo proposal using approval `{{approval_uri}}`. Show the labeled simulated 90-day adoption result, target, denominator, variance in percentage points, and the pending healthcare outcome. Include the Evaluation artifact URI.
