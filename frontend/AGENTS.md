# CareAtlas frontend agent guide

This is the Next.js app for CareAtlas: the public landing page, Google sign-in (Auth.js, Prisma, PostgreSQL) and the planning workspace under `/dashboard`. The workspace runs on a fixture backend until the live Atlas connection (PLAN.md 4f). Also follow the [root agent guide](../AGENTS.md).

## Read first, in this order

1. [Code standards](docs/CODE_STANDARDS.md): how to write code here
2. [Spec](docs/SPEC.md): what to build and its acceptance criteria
3. [Plan](docs/PLAN.md): phases, success criteria and backlog
4. [Status](docs/STATUS.md): current phase, decisions and open questions
5. [Brand](docs/BRAND.md): tokens, fonts, number formats and tone
6. [Tech stack](docs/TECH_STACK.md): libraries, tooling and hosting
7. [Process](docs/PROCESS.md): workflow from spec to pull request

## Rules

- Build only what the SPEC and the current PLAN phase require. Add new needs to the SPEC first.
- Keep code at the top level (`app/`, `components/`, `lib/`). There is no `src/` folder.
- Use npm for every command, on Node 24 (`nvm use`). Start Postgres with `npm run db:up` before running the app or the e2e tests.
- Use brand tokens, never raw colors. Label hypothetical, illustrative, modeled, predicted and estimated values where they appear.
- Use the four product steps from the [root guide](../AGENTS.md#product-flow): Discover, Proposal, Adjust and Evaluate.
- Keep authentication, cloud credentials and ADK tool calls server-side. The browser talks only to `/api/v1`.
- `/dashboard` and `/api/v1` require a session. Check it in `proxy.ts` and again on the server with `auth()`. Never trust the client.
- Never commit secrets. Local values go in `.env.local`. Document each new setting in `.env.example`.
- Update [STATUS.md](docs/STATUS.md) at the end of each phase.

## Project references

- [Frontend–backend contract v1](../docs/frontend-backend-contract.md): API operations, SSE events, retries and acceptance checks
- [Workspace plan](../docs/careatlas-team-playbook.html#workspace) covers screens and the demo walkthrough.
- [Team playbook](../docs/careatlas-team-playbook.html) covers scope, team ownership and release criteria.
- [Backend scenario scripts](../scripts/README.md) exercise the hosted agent and its artifacts.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
