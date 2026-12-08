# CareAtlas frontend

This directory is reserved for the team's Next.js app. The frontend owner builds the planning workspace and contextual chat here. The Python backend lives in `../agent/`.

Use the same selected scenario, run and tract in the workspace and in messages to Atlas. Both the budget control and chat retrieve the saved allocation by run ID. This keeps the Proposal, Adjust and Evaluate steps consistent when a planner changes the budget.

- [Frontend–backend contract v1](../docs/frontend-backend-contract.md) covers the proposed HTTP operations, streaming events, payloads, retries and demo acceptance cases.
- [Design brief](../docs/careatlas-design-prompt.md) covers the screens and walkthrough.
- [Team playbook](../docs/careatlas-team-playbook.html) covers the Mississippi data, scoring rules and team handoffs.

## Docs

Start with the [frontend agent guide](AGENTS.md). It lists the [spec](docs/SPEC.md), [plan](docs/PLAN.md), [status](docs/STATUS.md), [brand](docs/BRAND.md), [tech stack](docs/TECH_STACK.md), [process](docs/PROCESS.md) and [code standards](docs/CODE_STANDARDS.md).

## Run locally

Needs Node 24 (`nvm use`) and Docker.

```sh
npm install
cp .env.example .env.local   # then set AUTH_SECRET (npx auth secret) and the Google OAuth client
npm run db:up                # PostgreSQL on localhost:5433
npm run db:migrate
npm run dev                  # http://localhost:3000
```

Checks: `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e`. The end-to-end tests use the `careatlas_test` database and sign in without Google.
