# CareAtlas frontend

This Next.js app has the public landing page, Google sign-in and the planning workspace: **Discover → Proposal → Adjust → Evaluate** with Atlas beside every step. The `/api/v1` route handlers are the browser adapter. They call a planning backend chosen by `CAREATLAS_BACKEND`: `fixture`, recorded Atlas data, works today. `live`, Atlas on Agent Runtime, comes in PLAN.md 4f.

The budget control and chat call the same allocation operation, and each accepted edit saves a new run. The workspace sends the selected run and tract with each message to Atlas.

```mermaid
flowchart LR
  B[Browser] -->|/api/v1| R[Route handlers]
  R --> P[lib/planning: scenarios, runs, memos, chat turns]
  P --> D[(PostgreSQL: run index, idempotency, chat events)]
  P --> K{CAREATLAS_BACKEND}
  K -->|fixture| F[lib/backend/fixture]
  K -->|live, 4f| A[Atlas on Agent Runtime]
```

- [Frontend–backend contract v1](../docs/frontend-backend-contract.md) covers the proposed HTTP operations, streaming events, payloads, retries and demo acceptance cases.
- [Workspace and demo walkthrough](../docs/careatlas-team-playbook.html#workspace) covers the screens and interaction design.
- [Backend scenario scripts](../scripts/README.md) exercise the hosted agent and download real example payloads while the browser adapter is in development.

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

## Fixture data

`fixtures/atlas/` holds the fixture backend's data: a 65-tract Discovery artifact, audit-only demographics, map shapes, and parity results from the agent's own Python. Tract facts come from `data/*.parquet`. Predicted gaps and drivers come from an ordinary least squares stand-in, so the workspace labels the model `fixture-ols-ms65-v1`. To rebuild after the agent's allocation or memo code changes, run this from the repository root:

```sh
uv run --no-project --with reportlab==4.4.4 python frontend/scripts/build_atlas_fixtures.py
```

The parity tests then show whether the TypeScript fixture still matches the Python.

## Container

The `Dockerfile` builds two images: `careatlas-web`, the Next.js server, and `careatlas-web-migrate`, which applies database migrations. Cloud Run runs the migrate image as a job before each release. Settings come from the environment at run time, never from the image.

```sh
npm run docker:build      # both images
npm run docker:migrate    # migrations against the local database
npm run docker:run        # http://localhost:3000, settings from .env.local
```

To run the end-to-end tests against the container, start it on port 3100 with the settings in `tests/e2e/test-env.ts`, then run `E2E_BASE_URL=http://localhost:3100 npm run test:e2e`.
