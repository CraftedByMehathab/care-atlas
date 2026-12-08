# CareAtlas frontend

This directory is reserved for the team's Next.js app. The frontend owner builds the planning workspace and contextual chat here. The Python backend lives in `../agent/`.

Use the same selected scenario, run and tract in the workspace and in messages to Atlas. Both the budget control and chat retrieve the saved allocation by run ID. This keeps the Allocate, Equity and Proposal views consistent when a planner changes the budget.

- [Frontend–backend contract v1](../docs/frontend-backend-contract.md) covers the proposed HTTP operations, streaming events, payloads, retries and demo acceptance cases.
- [Design brief](../docs/careatlas-design-prompt.md) covers the screens and walkthrough.
- [Team playbook](../docs/careatlas-team-playbook.html) covers the Mississippi data, scoring rules and team handoffs.
