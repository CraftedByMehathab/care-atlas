# Status

**Current phase:** Phase 4, planning workspace. 4a to 4e are built and tested on the fixture backend, on branch `feat/planning-workspace`, not deployed. 4f (live backends) waits on the agreements in [PLAN.md 4.0](PLAN.md#40-agreements-with-the-agent-owner-blocks-4f-only), and 4g (release) on 4f and approval to deploy. The pilot stays live at https://careatlas-web-566273655859.us-central1.run.app.

## Deployment

| Item | Value |
|---|---|
| Service | `careatlas-web`, revision `careatlas-web-00001-8mc`, public |
| URL | https://careatlas-web-566273655859.us-central1.run.app |
| Project and region | `qwiklabs-gcp-00-1216275f54af` (Qwiklabs lab, temporary), `us-central1` |
| Image tag | `a4c0aef` in `us-central1-docker.pkg.dev/qwiklabs-gcp-00-1216275f54af/careatlas` |
| Database | Cloud SQL `careatlas-db`, PostgreSQL 17, Enterprise, `db-f1-micro`, database `careatlas` |
| Runtime identity | `careatlas-web@qwiklabs-gcp-00-1216275f54af.iam.gserviceaccount.com` |
| Runbook | [DEPLOY.md](DEPLOY.md) |

## Phase 4a to 4e checks (2026-12-08, fixture backend)

| Check | Result |
|---|---|
| `npm run lint`, `format:check`, `typecheck`, `build` | Pass |
| `npm test` (adds allocation and memo CSV parity with the agent's Python, event translation, money, SSE frames, the fixture Atlas's budget reading, reports, audit and evidence) | 58 passed |
| `npm run test:e2e` (adds workspace shell, Discover, Adjust, Evaluate and planning API specs; flows run at desktop width, layout at all three) | 96 passed, 57 skipped by width |
| SPEC criteria 11 to 18 in e2e against fixtures | Pass. The live half of each waits on 4f. |
| Contract first integration check, steps 1 to 5, by `curl` against a production build | Pass: $2M then $1.4M through chat and the control give identical rows and totals; resume after event 2 adds no run; $0 gives an unavailable audit; PDF and CSV download; approval freezes the run |
| Visual review of all four steps at 1280 px | Done |

## Phase 3b checks (2026-12-08)

| Check | Result |
|---|---|
| Migrate job on Cloud SQL | Applied `20261208185234_auth` |
| `curl` checks: `/` 200, `/api/v1/me` 401 with the contract body, `/dashboard` redirects to `/signin` | Pass |
| Signed-out e2e suite against the Cloud Run URL | 45 passed, 3 skipped by width |
| Manual Google sign-in on the Cloud Run URL, with a lab account and a second account | Both reached `/dashboard` with the name in the header |
| Sign-out | Deleted the session row (checked in Cloud SQL through a one-off job, counts and timestamps only) |

## Phase 3a checks (2026-12-08)

| Check | Result |
|---|---|
| `npm run lint`, `format:check`, `typecheck` | Pass |
| `npm test` | 24 passed |
| `npm run test:e2e` (adds keyboard reach and focus on `/`, `/signin` and `/dashboard`, and axe on `/signin`) | 66 passed, 3 skipped by width |
| Lighthouse 13.7.0 accessibility, mobile and desktop presets, production build | 100 on `/`, `/signin` and `/dashboard` (signed in) |
| `npm run test:e2e` against the `careatlas-web` container | 66 passed, 3 skipped by width |
| `careatlas-web-migrate` on an empty database | Created `User`, `Account`, `Session` and `VerificationToken` |
| Runner image | 450 MB, runs as `node`, no `.env` file inside |
| Migrate image | 2.77 GB, because it carries the full dev install. It only runs as a job. |

## Phase 2 checks (2026-12-08)

| Check | Result |
|---|---|
| `npm run lint`, `format:check`, `typecheck`, `build` (`/` partially prerendered) | Pass |
| `npm test` (adds header links, section ids, account link and skip link) | 24 passed |
| `npm run test:e2e` at 375, 768 and 1280 px (adds Sign in, user name, wordmark from `/dashboard`, section scrolling, phone layout, skip link, focus ring, signed-in axe in light and dark) | 51 passed, 3 skipped by width |
| Served HTML of `/` holds the header and all sections, and the account link streams in after them | Done |
| Visual review at 375, 768 and 1280 px | Done |

## Phase 1 checks (2026-12-08)

| Check | Result |
|---|---|
| `npm run lint`, `format:check`, `typecheck`, `build` (`/` static) | Pass |
| `npm test` (sections, CTA, labels, footer, copy rules, route access) | 17 passed |
| `npm run test:e2e` at 375, 768 and 1280 px, including axe in light and dark mode | 27 passed |
| Visual review of light, dark and mobile screenshots | Done |

## Phase 0 checks (2026-12-08)

| Check | Result |
|---|---|
| `npm run lint`, `format:check`, `typecheck`, `build` | Pass |
| `npm test` (route access, home page) | 10 passed |
| `npm run test:e2e` (smoke, SPEC criteria 8 and 9, at 375 px and 1280 px) | 8 passed |
| Token contrast (text and status colors on backgrounds, light and dark) | All at least 4.5:1 |
| Manual Google sign-in on localhost | Pending: needs the Google OAuth client in `.env.local` |

## Decisions

| Date | Decision |
|---|---|
| 2026-12-08 | The pilot is the public landing page only. Workspace views are in the backlog. |
| 2026-12-08 | **Start planning** links to a protected `/dashboard` placeholder until the workspace exists. It replaces the earlier `/plan` placeholder. |
| 2026-12-08 | Phase 0 adds Auth.js v5 (pinned beta) with Google sign-in, the Prisma adapter and PostgreSQL: Docker locally, Cloud SQL in production. `/dashboard` and `/api/v1` require sign-in. The landing page stays public. |
| 2026-12-08 | The planning adapter is proposed. Next.js route handlers can use contract fixtures while integration is in progress. The hosted Atlas scenario scripts exercise the backend independently. |
| 2026-12-08 | The brand uses the shadcn preset with deep teal in place of cyan. |
| 2026-12-08 | Preset `b312zq0EXg` now resolves to style Sera with Mist neutrals and an emerald primary, not Rhea, Stone and Cyan as BRAND.md recorded. The tokens and fonts in `globals.css` were set by hand to BRAND.md. |
| 2026-12-08 | No `src/` folder: `app/`, `components/`, `lib/`, `auth.ts` and `proxy.ts` sit at the top of `frontend/`. |
| 2026-12-08 | Node 24 and local Postgres on port 5433. |
| 2026-12-08 | The project standard is **Discover → Proposal → Adjust → Evaluate**. Evaluate means projected reports for the selected run (estimated reach, spending split, equity audit, board memo). The root agent guide, playbook and frontend–backend contract describe this flow. |
| 2026-12-08 | Buttons use a small radius and sentence case instead of the preset's square, uppercase style, to match BRAND.md. |
| 2026-12-08 | Phase 1 hero uses an illustrative Allocate preview with no real data. The page shows only scope facts and hypothetical budgets. The footer links to github.com/CraftedByMehathab/care-atlas. |
| 2026-12-08 | `rolldown` is a direct dev dependency. Without it, npm 11 left Rolldown's platform binaries out of the lockfile and Vitest failed after a reinstall. |
| 2026-12-08 | `npm audit` reports a high-severity advisory in `effect`, used by the Prisma 7 CLI's config loader (dev only, not bundled into the app). Its fix downgrades Prisma to 6, so it is accepted until Prisma ships a patched release. |

| 2026-12-08 | One site header in the root layout on every page, including `/signin`. The account slot is the only part that reads the session, inside `<Suspense>`. |
| 2026-12-08 | `/` is now partially prerendered: a static shell with the header and sections, and the account link streamed at request time. This replaces the Phase 1 "static" check. |
| 2026-12-08 | Section links are hidden below the `md` breakpoint, with no mobile menu. The hero's **See how it works** link leads into the page on phones. |
| 2026-12-08 | The header shows the user's name linking to `/dashboard`. Sign out stays on the dashboard. |
| 2026-12-08 | Run npm through `nvm use` (Node 24). On Node 22, Vitest's jsdom fails to load with `ERR_REQUIRE_ESM`. |

| 2026-12-08 | The accessibility pass found nothing to fix. Text links keep the browser's default focus outline, which the keyboard test accepts as visible. |
| 2026-12-08 | Lighthouse stays a manual check recorded here. axe runs in the e2e suite and covers the same rules. |
| 2026-12-08 | The Docker build pins npm 11.5.1. npm 11.21, in `node:24-slim`, rejects the lockfile for missing optional platform packages under Vite's nested `lightningcss`. Refreshing the lockfile with npm 11.21 fixes it too, but then local npm should be upgraded to match. |
| 2026-12-08 | One Dockerfile builds the runner and the migrate image, so the runtime image has no Prisma CLI. |
| 2026-12-08 | Phase 3b deploys to the agent's Qwiklabs project in `us-central1`, on the Cloud Run URL. It is temporary, so the runbook must rebuild from scratch in a new project. |
| 2026-12-08 | Anyone with a Google account can sign in. The OAuth consent screen is published so sign-in isn't limited to test users. |
| 2026-12-08 | The Cloud SQL `DATABASE_URL` uses `localhost` as the host with the socket in `?host=`. Prisma's migration engine rejects an empty host; `pg` accepts both. |
| 2026-12-08 | Database checks in the cloud run as one-off executions of the migrate job with `--args`, so Cloud SQL stays closed to the internet. |
| 2026-12-08 | The workspace uses two backends: Atlas on Agent Runtime (`careatlas-dev`) for chat, saved runs, the equity audit and the board memo, and the Cloud Run GIS server (`care-atlas-ms-track2`) for map geometry, facilities and closures only. Funding figures come only from Atlas, because the two allocate differently. |
| 2026-12-08 | The `frontend/planning-workspace` prototype is ported view by view, not merged. |
| 2026-12-08 | Scenarios and the run index live in the frontend's PostgreSQL; run contents stay in the agent's artifacts. Confirm with the backend owner (root guide names Firestore). |
| 2026-12-08 | Phase 4 builds the workspace on a fixture backend made of recorded Atlas artifacts, then switches to the live backends in 4f. Only 4f waits on the agent owner. |
| 2026-12-08 | The workspace calls Discovery, allocation, memo drafting and approval directly as deterministic operations that share code with Atlas's tools. Atlas is used only for chat, because a chat turn takes 111 to 194 s. |
| 2026-12-08 | Estimated reach shows as unavailable with its reason. `allocate()` leaves `potential_households` null by design, because modeled locations aren't household counts. |
| 2026-12-08 | The fixtures are built from the prototype's tract facts with the agent's own `allocate()` and `render_proposal()`, not recorded from the live Atlas, which needs the lab project. Parity tests keep the TypeScript fixture identical to the Python. |
| 2026-12-08 | The adapter is the Next.js route handlers. `lib/planning/` holds the services and `lib/backend/` the boundary to Atlas, so a FastAPI adapter could replace the route handlers. |
| 2026-12-08 | The budget control's edit must name the current run as its base (`409` otherwise). A chat message is checked the same way before streaming, and Atlas's saved run then goes on top of the latest run. |
| 2026-12-08 | Chat events are saved in PostgreSQL as they arrive, and every response, first or resumed, reads them. Resume works on any instance and never starts a second turn. |
| 2026-12-08 | An approved memo freezes its run: drafting another memo for that run returns `409`. One approval per memo version. |
| 2026-12-08 | Another planner's scenario page shows the not-found page with status 200, because it renders inside a streamed Suspense boundary. The API returns `404`. |
| 2026-12-08 | The map is an SVG of the prototype's projected shapes and is pointer-only; the ranked table is the keyboard route to every tract. |
| 2026-12-08 | Allocation tables open on funded rows, with a one-line summary of the conditional tablet kits and their reason; a filter shows the rest. |
| 2026-12-08 | Base UI keeps `tabindex="0"` on disabled buttons. The keyboard test skips disabled controls, which Tab correctly passes over. |

## Open questions

- Two local Postgres containers come from `compose.yaml`: `frontend-postgres-1` (older, holds port 5433, used by every test) and `careatlas-postgres-1` (created by `npm run db:up` after `name: careatlas` was added, no port). Remove one with the owner's go-ahead.
- Move to a lasting Google Cloud project before the lab project expires. `docs/DEPLOY.md` is written to rebuild there.
- The frontend–backend contract still describes the post-approval Evaluate fixture and KPI targets and names views Allocate and Equity. Review with the backend owner to align it with the four steps.
- Project domain for deployment
- "Proposal" names both step 2 (Atlas's funding proposal) and the specialist that writes the board memo. Consider renaming the specialist, for example to Memo, with the backend owner.
- The Phase 4 agreements with the agent owner: [PLAN.md 4.0](PLAN.md#40-agreements-with-the-agent-owner-blocks-4f-only), items 1 to 7.
- The contract additions in this phase need the backend owner's review (PROCESS.md): `GET /scenarios`, `GET /map`, run history in the scenario, run `sequence`, `source` and `created_at`, unit and county fields on rows, tract facts on evidence rows, and `approved_at` on memos.
- The live GIS map route's shape format, and its projection into the workspace's `MapData`, are settled in 4f.
- The Hinds tracts are small on the map at its current extent. An inset would help.
