# Tech stack

| Area | Choice | Notes |
|---|---|---|
| Framework | Next.js, App Router | Server components by default. Client components only for interaction. |
| Language | TypeScript, strict mode | |
| Styling | Tailwind CSS | Tokens in `app/globals.css`. See [BRAND.md](BRAND.md). |
| Components | shadcn/ui, preset `b312zq0EXg` | Tabler icons |
| Fonts | `next/font/google` | Instrument Sans and JetBrains Mono |
| Authentication | Auth.js v5 (`next-auth@5.0.0-beta.32`, pinned) | Google provider and database sessions. v5 is still beta but is the release built for the App Router and supports Next.js 16. |
| Database | PostgreSQL 17 | Docker Compose locally on port 5433. Cloud SQL for PostgreSQL in production. In the pilot it holds auth tables only. |
| ORM | Prisma 7 with `@prisma/adapter-pg` and `@auth/prisma-adapter` | Generated client in `generated/prisma` |
| Route protection | `proxy.ts` (Next.js 16's replacement for middleware), plus `auth()` in server code | |
| Runtime | Node.js 24 | `.nvmrc`; Prisma 7 needs 22.12 or later |
| Package manager | npm | No other package managers. `.npmrc` saves exact versions. |
| Lint and format | ESLint and Prettier | |
| Unit and component tests | Vitest and Testing Library | |
| End-to-end tests | Playwright | |
| Hosting | Google Cloud Run | Standalone Next.js output in a container. Secrets in Secret Manager. |

Confirm current versions and setup commands with Context7 when scaffolding in Phase 0.

## After the pilot

- Next.js route handlers under `/api/v1` serve typed fixtures that follow the [frontend–backend contract](../../docs/frontend-backend-contract.md), including the chat SSE stream.
- A single server adapter then swaps the fixtures for the agent backend. Authentication, cloud credentials and ADK calls stay server-side.
- The adapter must stay replaceable by a thin FastAPI service on Cloud Run, as the [root agent guide](../../AGENTS.md) requires.
