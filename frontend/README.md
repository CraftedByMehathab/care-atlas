# CareAtlas frontend

This Next.js pilot has the landing page, site navigation, Google sign-in and a protected dashboard placeholder. The planning workspace will connect to the Python backend in `../agent/` through the proposed browser adapter.

Use the same selected scenario, run and tract in the workspace and in messages to Atlas. Both the budget control and chat retrieve the saved allocation by run ID. This keeps the Proposal, Adjust and Evaluate steps consistent when a planner changes the budget.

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

## Container

The `Dockerfile` builds two images: `careatlas-web`, the Next.js server, and `careatlas-web-migrate`, which applies database migrations. Cloud Run runs the migrate image as a job before each release. Settings come from the environment at run time, never from the image.

```sh
npm run docker:build      # both images
npm run docker:migrate    # migrations against the local database
npm run docker:run        # http://localhost:3000, settings from .env.local
```

To run the end-to-end tests against the container, start it on port 3100 with the settings in `tests/e2e/test-env.ts`, then run `E2E_BASE_URL=http://localhost:3100 npm run test:e2e`.
The end-to-end tests use the `careatlas_test` database and sign in without Google. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e`.
