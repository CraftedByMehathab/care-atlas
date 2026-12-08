# Plan

Each phase starts only when the previous one meets its success criteria. Tests come from these criteria. Criteria numbers refer to the [SPEC](SPEC.md#acceptance-criteria).

## Phase 0: Scaffold and authentication

Versions checked on 2026-12-08: Next.js 16.5, Tailwind CSS 4.3, shadcn CLI 4.24, Vitest 5.1, Playwright 1.65, Auth.js 5.0.0-beta.32, `@auth/prisma-adapter` 2.11, Prisma 7.10 and Node 24 (Prisma 7 needs 22.12 or later; `.nvmrc` pins 24). Pin exact versions in `package.json`.

### Steps

1. **Create the app.** `frontend/` already holds docs, `README.md`, `AGENTS.md` and `CLAUDE.md`, and `create-next-app` refuses a folder with those files. Generate the app in a temporary folder, then copy it in without overwriting the docs:
   ```sh
   npx create-next-app@16.5.1 careatlas-web --ts --app --tailwind --eslint \
     --import-alias "@/*" --use-npm --disable-git
   ```
   Merge the generated `AGENTS.md` note on Next.js 16 docs into ours as one line. Remove the starter page content and the sample assets in `public/`.
2. **Add shadcn/ui.** Run `npx shadcn@4.24.1 init --preset b312zq0EXg` in `frontend/`. Keep `components.json` and `lib/` as generated.
3. **Set brand tokens.** In `app/globals.css`, replace the cyan values with deep teal for `primary`, `ring` and `chart-1`. Add the `citation`, `positive`, `negative` and `warning` tokens for light and dark mode. Check that teal text meets 4.5:1 contrast.
4. **Load fonts.** In `app/layout.tsx`, load Instrument Sans and JetBrains Mono through `next/font/google` and map them to `--font-sans` and `--font-mono`. Set `lang="en"` and the page title and description.
5. **Set up formatting.** Add Prettier with `prettier-plugin-tailwindcss` and `eslint-config-prettier`. Add the `format` and `format:check` scripts.
6. **Set up unit tests.** Add Vitest, `jsdom`, `@testing-library/react` and `@testing-library/jest-dom`. Vite 8 compiles JSX and resolves tsconfig paths on its own, so no Vite plugins are needed. Put the config in `vitest.config.mts`. Add the `test` script.
7. **Set up end-to-end tests.** Add `@playwright/test` with Chromium only. Its `webServer` runs `npm run build && npm run start`. Projects run at 375 px and 1280 px. Add the `test:e2e` script.
8. **Prepare for Cloud Run.** Set `output: "standalone"` in `next.config.ts`. Add `.nvmrc` with `24`. Add `.gitignore` entries for `.next/`, `node_modules/`, `generated/`, `.env.local`, `test-results/` and `playwright-report/`. The Dockerfile comes in Phase 3.
9. **Start local Postgres.** Add `compose.yaml` with `postgres:17` on host port 5433 (5432 is often taken by other local projects), a named volume and a `careatlas_test` database for e2e tests. Add the `db:up` and `db:down` scripts.
10. **Set up Prisma.** Install `prisma`, `@prisma/client` and `@prisma/adapter-pg`. Add `prisma.config.ts` and `prisma/schema.prisma` with the `prisma-client` generator writing to `generated/prisma` (git-ignored). Add the Auth.js models `User`, `Account`, `Session` and `VerificationToken`. Create the first migration with `npx prisma migrate dev --name auth`. `lib/db.ts` exports one `PrismaClient` built with the `pg` adapter. Add the `db:migrate` and `db:generate` scripts, and run `prisma generate` on `postinstall`.
11. **Set up Auth.js.** Install `next-auth@5.0.0-beta.32` (pinned) and `@auth/prisma-adapter`. Configure Google, the Prisma adapter and database sessions in `auth.ts`, and the `/signin` page in `pages`. Add `app/api/auth/[...nextauth]/route.ts`. Create the Google OAuth client in the GCP project with the redirect URI `http://localhost:3000/api/auth/callback/google`.
12. **Protect routes.** In `proxy.ts`, signed-out requests to `/dashboard` redirect to `/signin?callbackUrl=…`. Signed-out requests to `/api/v1/*` get the `401` contract error. The dashboard page checks `auth()` again through `lib/current-user.ts`. Add `GET /api/v1/me`, the `/signin` page (one Google button) and the `/dashboard` placeholder with **Sign out**.
13. **Document settings.** In `.env.example`, document `DATABASE_URL`, `AUTH_SECRET` (`npx auth secret`), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and `AUTH_URL`, with purpose, required status and safe examples. Real values go in `.env.local`, which is never committed.
14. **Smoke tests.** Write a Vitest test that renders the home page and finds the CareAtlas heading. Write a Playwright test that loads `/`, checks the title and checks that the body uses Instrument Sans.
15. **Auth tests.** No Google calls in tests. A Playwright fixture seeds a `User` and `Session` row in a test database and sets the `authjs.session-token` cookie. Tests cover SPEC criteria 8 and 9. A Vitest test covers the proxy's route decisions: public, redirect or `401`.

### Files

`package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `.prettierrc`, `postcss.config.mjs`, `components.json`, `vitest.config.mts`, `playwright.config.ts`, `.nvmrc`, `app/layout.tsx`, `app/page.tsx` (a heading only), `app/globals.css`, `lib/`, `tests/unit/home.test.tsx`, `tests/e2e/smoke.spec.ts`, `compose.yaml`, `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/`, `lib/db.ts`, `auth.ts`, `proxy.ts`, `app/api/auth/[...nextauth]/route.ts`, `app/api/v1/me/route.ts`, `app/signin/page.tsx`, `app/dashboard/page.tsx`, `lib/current-user.ts`, `.env.example` and `tests/e2e/auth.spec.ts`.

### Done when

- `npm run lint`, `npm run format:check`, `npm test`, `npm run build` and `npm run test:e2e` pass, with Postgres started by `npm run db:up`.
- A manual Google sign-in on localhost reaches `/dashboard`, creates `User`, `Account` and `Session` rows, and sign-out removes the session.
- SPEC criteria 8 and 9 pass.
- `npm run dev` serves `/` with brand fonts and teal tokens in light and dark mode.
- The docs in `frontend/` are unchanged, apart from the one-line `AGENTS.md` merge.
- [STATUS.md](STATUS.md) records Phase 0 as done.

## Phase 1: Landing page

The home page renders as static HTML: no session read and no data fetch. Copy lives in the components. There is no CMS.

### Components

| File | Purpose |
|---|---|
| `components/value-label.tsx` | Small badge for **Hypothetical**, **Illustrative**, **Modeled**, **Predicted** and **Estimated**. The workspace reuses it later. |
| `components/allocation-status.tsx` | Badge for funded, conditional, deferred and ineligible, with a status color and text |
| `components/landing/hero.tsx` | Problem statement, the $2M question with a Hypothetical label, and **Start planning** linking to `/dashboard` |
| `components/landing/allocation-preview.tsx` | Illustrative Adjust mock at a hypothetical $1.4M: Tract A wireline subsidy (funded), Tract B tablet kit (conditional: cellular coverage unverified), Tract C wireline subsidy (deferred: over budget) |
| `components/landing/how-it-works.tsx` | The four steps in order: Discover, Proposal, Adjust and Evaluate |
| `components/landing/atlas-assistant.tsx` | Atlas and its four specialists. Chat and the budget control save the same run. |
| `components/landing/scope.tsx` | 65 tracts and the six counties, with Hinds marked as the urban comparator |
| `components/landing/walkthrough.tsx` | The four demo steps as an ordered list |
| `components/landing/data-trust.tsx` | The five sources with provenance (real or modeled), labeling rules, and associations rather than causes |
| `components/landing/site-footer.tsx` | Name, Apache 2.0 license and repository link |
| `app/page.tsx` | Composes the sections in SPEC order, each a `<section>` with an `h2` and an `id` for anchors |

Use shadcn `Button` and `Badge` (`npx shadcn add badge`) and Tabler icons with `aria-hidden`. Use brand tokens only. Numbers use the mono font with tabular figures.

### Tests

- **Unit, `tests/unit/landing.test.tsx`:**
  - The `h2` headings appear in SPEC order.
  - **Start planning** links to `/dashboard`.
  - $2 million carries a Hypothetical label, and the preview carries an Illustrative label.
  - The broadband source says "Modeled".
  - The footer has the license and repository link.
  - The page has exactly one `h1`.
- **Copy rules, `tests/unit/landing-copy.test.tsx`:** the rendered text contains none of "causes", "proves", "guarantee", "will improve" or "!", and no number other than the scope facts and budgets (criteria 6 and 7).
- **End-to-end, `tests/e2e/landing.spec.ts`:**
  - All sections are visible.
  - No horizontal scroll at 375 px, 768 px and 1280 px. Add a 768 px Playwright project.
  - Light and dark color schemes render different backgrounds.
  - Signed out, **Start planning** lands on `/signin`.
  - `@axe-core/playwright` reports no violations, in both schemes.

### Done when

- SPEC criteria 1 (sections and CTA), 3 (responsive), 4 (light and dark), 6 (labels) and 7 (no causal claims) pass in the tests above.
- Lint, format check, type check and build pass. The build shows `/` as static.
- [STATUS.md](STATUS.md) records Phase 1 as done.

## Phase 2: Navigation

One site header on every page: the wordmark, links to the landing sections, and **Sign in** or the signed-in user's name. With `cacheComponents` on, the header and page content stay in the prerendered static shell. Only the account slot reads the session, inside `<Suspense>`, and streams in at request time. The build then lists `/` as partially prerendered instead of fully static. That is expected and replaces the Phase 1 "static" check.

### Components

| File | Purpose |
|---|---|
| `lib/landing-sections.ts` | One list of `{ id, label }` for the five anchored sections, in page order. A unit test checks that each id exists on the home page. |
| `components/site-header.tsx` | `<header>` with a skip link, the **CareAtlas** wordmark linking to `/` (text, not a heading), a `<nav aria-label="Sections">` of `/#id` links, and an `account` slot. Sticky, `bg-background` with a bottom border. |
| `components/account-link.tsx` | `AccountLink` (pure) renders **Sign in** linking to `/signin`, or the user's name (email if there is no name) linking to `/dashboard`, truncated with the full name in `title`. `AccountLinkFallback` reserves its place while the session streams in. |
| `components/header-account.tsx` | `HeaderAccount` (async) reads the user through `getCurrentUser()` and renders `AccountLink`. |
| `lib/current-user.ts` | Add `getCurrentUser()`: `io()`, then `auth()`, returning the user or `null`, with no redirect. Wrap it in React `cache()` and have `requireUser()` call it, so `/dashboard` reads the session once per request. |
| `app/layout.tsx` | Render `<SiteHeader />` above `{children}`, passing `<HeaderAccount />` in `<Suspense>` as its account slot. |
| `app/page.tsx`, `app/dashboard/page.tsx`, `app/signin/page.tsx` | Give each `<main>` `id="main"` for the skip link. |
| `components/landing/landing-section.tsx` | Raise `scroll-mt` to clear the sticky header. |

Below `md`, the section links are hidden, and the header holds only the wordmark and account slot. That keeps 375 px free of horizontal scroll without a client-side menu. The hero's **See how it works** link stays as the mobile path into the page.

Labels: How it works, Atlas, Scope, Walkthrough, Data. No figures in the header.

### Tests

- **Unit, `tests/unit/site-header.test.tsx`:**
  - The wordmark links to `/` and is not a heading. The landing page still has exactly one `h1`.
  - Section links follow `lib/landing-sections.ts` in order, and each `/#id` matches a rendered section id on the home page.
  - `AccountLink` with `null` shows **Sign in** linking to `/signin`. With a user, it shows the name linking to `/dashboard`, and the email when the name is empty.
  - The skip link targets `#main`.
- **End-to-end, `tests/e2e/navigation.spec.ts`:**
  - Signed out, the header shows **Sign in**, and following it reaches `/signin`.
  - Signed in (`signInAs`), the header on `/` shows "Test Planner" linking to `/dashboard`.
  - At 768 px and 1280 px, clicking each section link scrolls its `h2` into view below the sticky header (the heading's top is below the header's bottom edge).
  - At 375 px, the section links are hidden and the page has no horizontal scroll.
  - On `/dashboard`, the wordmark returns to `/` (criterion 2).
  - Keyboard: the first Tab focuses the skip link, Enter moves focus to `main`, and every header link shows a visible focus ring (criterion 5).
  - axe reports no violations on `/` signed in and on `/dashboard`, in light and dark mode. The existing signed-out axe test now covers the header too.
- Existing landing tests stay green. The copy rules test also covers the header's text.

### Done when

- SPEC criteria 2 and 10 pass, and criteria 1, 3, 4, 5 and 7 still pass with the header in place.
- Lint, format check, type check and build pass. The build lists `/` as partially prerendered, and the served HTML of `/` contains the header and all sections before the account slot streams in.
- [STATUS.md](STATUS.md) records Phase 2 as done, along with the decisions on the shared header, hidden mobile links and the partially prerendered `/`.

## Phase 3: Polish and deploy

Two parts. **3a** needs no cloud access and can start now. **3b** deploys to Google Cloud and waits on the answers listed under it.

### 3a: Accessibility pass and container

**Accessibility (criterion 5)**

- **Keyboard test, `tests/e2e/keyboard.spec.ts`:** on `/`, `/signin` and `/dashboard` (signed in), Tab through the page until focus returns to the top. Every link and button must be reached, and each must show a visible focus indicator: a non-zero outline or a ring box-shadow. The list of focusable elements comes from the DOM, so new links are covered without editing the test.
- **axe:** add `/signin` to the existing axe checks, in light and dark mode. `/` and the signed-in `/dashboard` are covered already.
- **Lighthouse:** run the accessibility category once per page with `npx lighthouse@<pinned> --only-categories=accessibility` against the production build, using Playwright's Chromium. `/dashboard` runs with a seeded session cookie. Each score must be at least 95. Record the scores in STATUS. This stays a manual check: axe already runs in CI and covers the same rules, so adding Lighthouse as a dependency isn't worth it.
- Fix what these find. Text links that rely on the browser's default outline get the same `focus-visible` ring as the header links, so focus looks the same everywhere.

**Container**

| File | Purpose |
|---|---|
| `Dockerfile` | Multi-stage on `node:24-slim`. `deps`: npm 11.5.1, the version that wrote the lockfile, then `npm ci`. `build`: `prisma generate`, `next build`. `runner`: copies `.next/standalone` and `.next/static` (there is no `public/` yet), runs as the non-root `node` user, `HOSTNAME=0.0.0.0`, listens on `PORT` (Cloud Run sets 8080), `CMD ["node", "server.js"]`. No secrets at build time. |
| `Dockerfile`, `migrate` target | Built from `deps` with `prisma/`, `prisma.config.ts` and OpenSSL. Runs `npx prisma migrate deploy`. It becomes a Cloud Run job in 3b, so the runtime image carries no Prisma CLI. |
| `.dockerignore` | Excludes `node_modules`, `.next`, `generated`, `.env*` (except `.env.example`), tests and their configs, reports and docs. |
| `playwright.config.ts` | When `E2E_BASE_URL` is set, skip `webServer` and test that URL instead. This lets the existing e2e suite run against the container. |
| `package.json` | `docker:build`, `docker:migrate` and `docker:run` scripts, using `.env.local` and the local database. |
| `README.md` | How to build and run the image locally. |

**Tests**

- Build the image, run the `migrate` target against the `careatlas_test` database, then run the runner image on port 3100 with the e2e settings, pointing at the compose Postgres through `host.docker.internal:5433`.
- With `E2E_BASE_URL=http://localhost:3100`, the full e2e suite passes against the container. That proves the standalone output includes Prisma, Auth.js and the static assets.
- The image runs as a non-root user and contains no `.env` file.

**Done when (3a)**

- Criterion 5 passes: the keyboard test and axe pass on all three pages, and Lighthouse accessibility is at least 95 on each.
- The e2e suite passes against the container, and lint, format check, type check, unit tests and build pass.
- STATUS records 3a, the Lighthouse scores and the image size.

### 3b: Deploy to Cloud Run

**Decisions (2026-12-08)**

| Decision | Choice |
|---|---|
| Project | The agent's Qwiklabs project, `qwiklabs-gcp-00-1216275f54af`. It is temporary: when the lab ends, the service, database and users go with it. The runbook must rebuild everything in a new project from scratch. |
| Region | `us-central1`. The agent runs in `us-east1`; the cross-region call adds little once the frontend talks to it. |
| Sign-in | Anyone with a Google account. No code change. The OAuth consent screen must be published ("In production"), because "Testing" limits sign-in to listed test users. Basic scopes (email, profile) need no Google verification. |
| Domain | The Cloud Run URL |
| Deploy tool | gcloud CLI on the developer's Mac, signed in with the lab account |

**Steps.** Each one goes into `docs/DEPLOY.md` as copyable commands that read `PROJECT_ID`, `REGION` and the resource names from shell variables, so a new project needs no edits.

1. **Install and sign in.** `brew install --cask google-cloud-sdk`, `gcloud auth login`, `gcloud config set project`, `gcloud auth configure-docker us-central1-docker.pkg.dev`.
2. **Preflight.** Check the lab account's role and the lab's time left. Enable `run`, `sqladmin`, `secretmanager`, `artifactregistry` and `iam`. Stop here if the lab blocks Cloud SQL or Secret Manager, because the deploy can't work without them.
3. **Artifact Registry.** Docker repository `careatlas` in `us-central1`.
4. **Cloud SQL.** PostgreSQL 17, instance `careatlas-db`, `--edition=ENTERPRISE --tier=db-f1-micro`. PostgreSQL 17 defaults to Enterprise Plus, which has no shared-core tier. Database `careatlas`, user `careatlas` with a generated alphanumeric password, so the connection string needs no URL-encoding. Automated backups on. Provisioning takes about 10 minutes.
5. **Secrets.** `careatlas-database-url` = `postgresql://careatlas:<password>@localhost/careatlas?host=/cloudsql/<PROJECT_ID>:us-central1:careatlas-db` (Prisma's migration engine rejects an empty host), `careatlas-auth-secret` from `npx auth secret`, and `careatlas-google-secret`. Values are piped from the shell, never written to files or the repo.
6. **Service account.** `careatlas-web` with `roles/cloudsql.client`, plus `roles/secretmanager.secretAccessor` on each of the three secrets only.
7. **Images.** `docker buildx build --platform linux/amd64`, because the Mac is arm64 and Cloud Run runs amd64. Tag both images with the git commit SHA and push them. If emulated builds are too slow, `gcloud builds submit` is the fallback.
8. **Migrate.** Create the Cloud Run job `careatlas-web-migrate` with the Cloud SQL instance attached and `DATABASE_URL` from its secret. Run it with `--wait`. On failure, stop.
9. **Service.** Deploy `careatlas-web`: public (`--allow-unauthenticated`), Cloud SQL attached, the three secrets as `DATABASE_URL`, `AUTH_SECRET` and `AUTH_GOOGLE_SECRET`, plus `AUTH_GOOGLE_ID`, `AUTH_TRUST_HOST=true` and `AUTH_URL`. The URL is predictable before the first deploy: `https://careatlas-web-<PROJECT_NUMBER>.us-central1.run.app`. Min 0 and max 2 instances, 512 MiB, 1 CPU.
10. **Google OAuth.** In the project that owns the existing OAuth client, add the redirect URI `<service URL>/api/auth/callback/google` and the JavaScript origin `<service URL>`. Publish the consent screen.
11. **Record.** STATUS gets the URL, project, region, image tag, and a note that everything is in a lab project.

**Each release after the first:** build and push the images with the new commit SHA, run the migrate job with `--wait`, then deploy the service with the new image. If the migration fails, the release stops before traffic moves. A deploy script or CI pipeline waits until these steps have run by hand a few times.

**Rollback:** `gcloud run services update-traffic careatlas-web --to-revisions=<previous>=100`. Migrations only add to the schema during the pilot, so an older revision still works.

**Tests**

- The signed-out e2e tests against the Cloud Run URL: `E2E_BASE_URL=<service URL> npx playwright test --grep-invert "signed in|signed-in|dashboard"`. Tests that seed a session need direct database access, so they stay local.
- Manual: `curl` checks for `/` (200), `/api/v1/me` (401 with the contract body) and `/dashboard` (redirect to `/signin`).
- Manual: Google sign-in on the Cloud Run URL with an account that isn't an OAuth test user, to confirm the consent screen is published.
- Cloud SQL: after the sign-in, `User`, `Account` and `Session` rows exist. After sign-out, the session row is gone.

**Done when (3b)**

- The Cloud Run URL serves `/` with the header and all sections, and the signed-out e2e tests pass against it.
- Signed out, `/dashboard` redirects to `/signin`, and `/api/v1/me` returns the `401` contract error.
- A Google sign-in on the Cloud Run URL reaches `/dashboard` and shows the user's name in the header. Sign-out ends the session.
- `docs/DEPLOY.md` rebuilds the deployment in an empty project, with no edits beyond the shell variables.
- STATUS records the service URL, project, region and image tag.

## Phase 4: Planning workspace

Builds the workspace in the [SPEC](SPEC.md#spec-planning-workspace-phase-4) on two backends: Atlas on Agent Runtime for chat, runs, audit and memo, and the Cloud Run GIS server for map geometry. The prototype on the `frontend/planning-workspace` branch is the starting point for the views. It is ported piece by piece, not merged, because it predates Phase 0: it has its own app setup, no sign-in or tests, a different design system, other step names, a post-approval Evaluate and its own fixture allocation rules.

**Order.** 4a to 4e build the whole workspace against a fixture backend that implements the contract with recorded Atlas artifacts. Only 4f, the switch to the live backends, waits on the agreements in 4.0, so the agent owner's work and the frontend run in parallel. This is the one exception to "each phase starts when the previous one is done".

### What the backends do today (probed and read 2026-12-08)

| Finding | Effect on the plan |
|---|---|
| One Atlas turn that allocates $1.4 million took **194 s**: about 75 s in Discovery, 35 s in Allocation, 75 s writing the answer. The GIS server's chat took 111 s for a one-line reply. | A budget control can't wait for an Atlas turn. Chat shows specialist progress while it waits. |
| The tools behind that turn are deterministic. `discover_tracts` runs one bounded BigQuery query, `allocate_budget` runs `planning.allocate()` and one audit query, and `draft_proposal` renders the memo without Gemini. The time goes to Gemini orchestration. | The workspace calls these operations directly (4.0, item 1) and uses Atlas only for conversation. Each direct call should take seconds. |
| Atlas saves Discovery and Allocation as artifacts with URIs, integer cents, snapshot ID, cost version, statuses and reason codes. | These artifact URIs are the contract's saved runs. The adapter maps them to opaque `run_id`s. |
| Artifacts are stored under the scope `sha256([user_id, session_id])`. Atlas finds earlier work through `last_discovery_uri`, `last_allocation_uri` and `last_proposal_uri` in session state. | Direct operations must run in the scenario's session scope and update the same state. Otherwise a chat edit made after a budget-control edit starts from the wrong run. |
| The two backends allocate differently. At $1.4 million the GIS server funds 5 tracts ($1,371,450, tablets included), while Atlas funds 2 wireline tracts ($1,400,000). | The workspace takes funding figures only from Atlas. The map uses GIS geometry, facilities and closures, never its buckets or costs. |
| Atlas returns allocation details inside tool responses and Markdown, not as a typed event. | The adapter reads the saved artifact for authoritative rows and totals, as the contract's `run_saved` describes. |
| The allocation artifact holds the equity audit: selected and baseline shares, both denominators, `delta_pp` and the comparison scope. An empty funded cohort returns `unavailable` with "No funded tracts". | The adapter builds the reports from the saved artifact: spending by intervention sums funded rows. No new backend report is needed. A $0 budget is the natural empty-cohort test. |
| `allocate()` sets `potential_households` to null on purpose: modeled broadband serviceable locations never become household counts. | Estimated reach is unavailable for every run, with that reason. Evaluate is built for it rather than waiting for a number. |
| Approval is an operator function, `operator.approve_proposal`, that writes an `approval` artifact. It also freezes the demo adoption target for the 90-day simulation. | The browser's **Approve** needs it as a direct operation (4.0, items 1 and 4). |
| The GIS server allows anyone to call it, with CORS `*`. Its chat shares one session across all users. | The browser never calls the GIS server. The adapter uses its map route only. |

### 4.0: Agreements with the agent owner (blocks 4f only)

1. **Planning operations.** Expose five calls outside the Gemini turn. Each takes the scenario's `user_id` and `session_id` and writes the same session state as its tool. To keep chat and the budget control on one allocation operation, extract the body of each tool into a function that both the tool and the direct call use.

   | Operation | Reuses | Returns |
   |---|---|---|
   | `discover(user_id, session_id)` | `EvidenceQueries.discover`, snapshot ID, artifact save | Discovery URI |
   | `allocate(user_id, session_id, discovery_uri, budget_cents)` | `planning.allocate()`, `EvidenceQueries.audit` | Allocation URI and totals |
   | `draft_memo(user_id, session_id, allocation_uri)` | `reporting.render_proposal` | Proposal, PDF and CSV URIs |
   | `approve(user_id, session_id, proposal_uri)` | `operator.approve_proposal` | Approval URI |
   | `read_artifact(user_id, session_id, uri)` | `ArtifactStore.get` | Manifest and bytes |

   Recommended home: custom methods on the `careatlas-dev` Agent Runtime app, so there is one deployment, one service account and one copy of the code. Fallback: a thin FastAPI service on Cloud Run that imports `care_atlas`, which the root guide allows.
2. **Selection in chat.** Agree how each message carries the selected run's URI and GEOID: a short context block that the adapter prepends and Atlas's instruction treats as the base run, or a session state update before the turn. Atlas then edits the run the planner is looking at, not just the latest one.
3. **Access.** Grant the frontend service account `roles/aiplatform.user` on `careatlas-dev` (or `run.invoker` on the fallback service) and invoker-only access to the GIS server. Then remove the GIS server's public access and CORS `*`. Because `read_artifact` serves the bytes, the frontend needs no bucket or Firestore access.
4. **Approval.** The `approval` artifact is the record, and the adapter keeps only its ID. Confirm that browser approvals may carry the demo adoption target, or split approval from the simulation's target.
5. **Records.** Confirm that scenarios and the run index live in the frontend's PostgreSQL, while run contents stay in artifacts. The root guide names Firestore for runs and approvals.
6. **Turn time.** Agree a turn-time target for chat, and whether Atlas reuses the session's Discovery artifact instead of running Discovery again on each budget turn.
7. **Contract.** Update the contract's routes, IDs and events to match what 4.0 settles, add `GET /scenarios`, and review the result with the backend owner (PROCESS.md).

### 4a: Data layer and fixture backend

| File | Purpose |
|---|---|
| `lib/contract/types.ts` | Contract payloads and SSE events, ported from the prototype's `types.ts` without its extensions |
| `lib/api-error.ts` | The contract error body, typed errors (`404`, `409`, `422`, `503`) and `withApiErrors` for route handlers |
| `lib/backend/types.ts` | `PlanningBackend`: `discover`, `allocate`, `draftMemo`, `approve`, `readArtifact`, `streamTurn`, `mapData`. `CAREATLAS_BACKEND=fixture` or `live` selects it. Development defaults to `fixture`. A production server has no default, so a deployment must choose. |
| `lib/backend/fixture/` | Saves artifacts locally in the agent's layout and scope. A scripted Atlas turn emits ADK-shaped events through the real event translation. The `careatlas-fixture-fault` cookie, read only by this backend, simulates an allocation `503` or a failed turn for e2e. |
| `lib/backend/allocate.ts` | Fixture-only TypeScript port of `planning.allocate()`, so the budget control works at any amount during development. Never used in live mode. |
| `fixtures/atlas/` | Built by `scripts/build_atlas_fixtures.py` with the agent's own `planning.allocate()` and `reporting.render_proposal()`: a 65-tract Discovery artifact from the prototype's tract facts (`data/*.parquet`, with stand-in OLS predictions), audit-only demographics, the $2M, $1.4M and $0 allocations and the $1.4M memo CSV for parity, and the prototype's projected map shapes. Recording from the live Atlas needs the lab project, so it moves to 4f. |
| `lib/event-translation.ts` | Pure function from ADK events to the contract's `specialist_started`, `answer_delta`, `run_saved`, `completed` and `failed` |
| `lib/planning/` | Scenarios, runs, memos and chat turns: ownership, idempotency keys scoped to user and operation, the stale `base_run_id` check, and reports and evidence built from the saved artifacts |
| `prisma/schema.prisma` | `Scenario` (owner, agent session ID, Discovery URI, budget, current run), `Run` (scenario, artifact URI, base run, budget, source `control` or `chat`), `IdempotencyRecord` (user, operation, key, request hash, response), `Message` and `MessageEvent` (stream resume), `Approval` (proposal URI, run, memo version, approval URI) |
| `app/api/v1/…` | The contract routes plus `GET /scenarios` and `GET /map`. Each checks the session and ownership, and calls only `lib/planning/`. |

**Stream resume.** The message route saves every translated event to `MessageEvent` before sending it. A repeated POST with the same key and `Last-Event-ID` replays the saved events after that ID. If the turn is still running, it waits for further events until the terminal one. The turn itself never restarts. This works across Cloud Run instances, because no event lives only in memory.

**Tests**

- The parity tests run the TypeScript `allocate` against the Python results at $2M, $1.4M and $0 (rows, order, statuses, reason codes and totals identical), and the memo CSV against the Python CSV byte for byte.
- Event translation runs against ADK events in both key styles: specialist calls, saved allocations from the state delta, partial and final text, and errors.
- Routes: a repeated key returns the original run, and a reused key with different input returns `409`. A stale `base_run_id` returns `409`. Another user's scenario or run returns `404`. A negative or malformed budget returns `422`, and $0 is accepted.
- Resume: a reconnect after event 2 gets events 3 and up, and the scenario still has one new run.

**Done when (4a):** every contract route answers from the fixture backend, the tests above pass, and contract integration-check steps 1 and 3 (budget-control path) pass against fixtures.

### 4b: Workspace shell and Atlas panel

`/dashboard` lists the planner's scenarios and creates one: covered Mississippi sample, $2 million by default. Creating a scenario runs `discover` and then the first `allocate`. `/dashboard/[scenarioId]` holds the four-step navigation, the run picker, and `?step=`, `?run=` and `?tract=` in the URL. The collapsible Atlas panel streams through `lib/sse-client.ts`, which resumes with `Last-Event-ID`, deduplicates by message and event ID, and follows `run_saved`. Ported from the prototype's `Workspace.tsx` and `Assistant.tsx`, restyled with BRAND.md tokens and shadcn components.

**Tests.** e2e on the fixture backend: create a scenario and reopen it after sign-out and sign-in, see only your own scenarios (criterion 11), switch steps, keep the selection after a reload, collapse the panel, show specialist progress and the streamed answer, and resume a stream cut off mid-turn. Plus keyboard reach and axe in light and dark mode on both pages (criterion 5).

### 4c: Discover

The tract map (the prototype's SVG `MapView`, with GIS geometry joined to evidence by GEOID), the ranked table and the evidence drawer (`DetailPanel`). The drawer shows observed and predicted gap, up to three signed drivers, recommendation, verification status and cited sources. Predicted values say Predicted, and modeled broadband says Modeled.

**Tests.** All 65 tracts appear on the map and in the table, and every GEOID joins to a shape. The drawer for a fixed GEOID matches the Discovery artifact row and its snapshot ID. The labels are present (criteria 12 and 18).

### 4d: Proposal and Adjust

Proposal shows the first $2 million run: rows by tract and intervention with status and reason, and proposed and remaining totals. Adjust adds the budget control and the run history. The control takes dollars, rejects a negative amount or more than two decimals inline, and stays disabled until the run is saved. Each run lists what changed from its base run by GEOID and intervention. Chat edits arrive through `run_saved`. A `409` shows the newer run before another edit is allowed.

**Tests.** The $2 million to $1.4 million replay through the control and through chat gives identical rows and totals, and funded costs plus remaining equal the budget. A conditional tablet kit shows its reason. Earlier runs stay readable. A disconnect resumes without a second run. A stale edit shows the newer run (criteria 13 to 15).

### 4e: Evaluate

For the selected run: spending by intervention, estimated reach shown as unavailable with its reason, the equity audit with shares, denominators and percentage-point differences, and the board memo. **Draft memo** calls `draft_memo` for that run, and the PDF and CSV download through `/artifacts/{id}/download`. **Approve** asks for confirmation, then freezes the memo version and its run. Every panel names its run, and projections carry the Estimated label. No 90-day scorecard.

**Tests.** Every report names the selected run. A $0 run shows the audit as unavailable with "No funded tracts". A simulated upstream failure keeps the last saved run on screen and offers a retry. Approve freezes the memo, and a later edit leaves it unchanged. Downloads of another user's artifact return `404` (criteria 14, 16, 17 and 18).

### 4f: Live backends (after 4.0)

| File | Purpose |
|---|---|
| `lib/backend/live.ts` | Agent Runtime client authenticated with Application Default Credentials: one managed session per scenario with the signed-in user's ID, streamed turns through `lib/event-translation.ts`, and the five planning operations |
| `lib/gis.ts` | Fetches `/api/gis/map-data` as the frontend service account and caches it in memory. The geometry changes only with a data release. |
| `.env.example` | `CAREATLAS_BACKEND`, `CAREATLAS_RUNTIME_RESOURCE` and `CAREATLAS_GIS_URL`, each documented |

The fixture backend stays for e2e. The contract and the [architecture](../../docs/architecture.md) are updated in the same change.

**Tests.** An opt-in live smoke test (`ATLAS_LIVE=1`) runs the contract's first integration check against `careatlas-dev`. It includes the replay through chat and through the control, which must produce identical rows and totals. Record new fixtures from the live run if the artifact shapes changed.

### 4g: Release

Deploy with the 4.0 grants and the new tables through the migrate job. The service needs these changes:

- `--timeout=600`, because a chat turn takes up to about 200 s and its SSE response holds the request open.
- Always-allocated CPU (`--no-cpu-throttling`), so a turn keeps saving events after the browser disconnects. Verify that resume works on Cloud Run before relying on it.
- `CAREATLAS_BACKEND=live` and the two backend URLs.

Run the replay on the Cloud Run URL and record the Agent Runtime and adapter latency in STATUS. Update DEPLOY.md.

### Done when (Phase 4)

- SPEC criteria 11 to 18 pass in e2e against the fixture backend, and once against the live backends.
- The root guide's replay passes on the deployed site: $2 million to $1.4 million through chat and the budget control, a disconnected stream, an empty funded cohort and an upstream failure.
- STATUS records the 4.0 agreements, measured latency and any contract changes.

## Backlog

- OpenTelemetry traces through the adapter to Cloud Trace, correlated with Agent Runtime request IDs
- A lasting Google Cloud project before the lab expires
- Design system: settle `DESIGN.md` (prototype) against `BRAND.md` with the prototype's author
