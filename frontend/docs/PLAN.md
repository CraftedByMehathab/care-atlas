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

- Run the accessibility pass and fix findings.
- Build a container and deploy it to Cloud Run with Cloud SQL for PostgreSQL. Store secrets in Secret Manager. Run `prisma migrate deploy` before traffic switches. Add the production Google redirect URI.

**Done when:** criterion 5 passes and the Cloud Run URL serves `/`, and Google sign-in reaches `/dashboard`.

## Backlog

These follow the pilot and need SPEC entries before work starts:

- Workspace shell with Discover → Proposal → Adjust → Evaluate navigation and a collapsible Atlas panel
- `/api/v1` route handlers serving [contract](../../docs/frontend-backend-contract.md) fixtures, including chat SSE
- Discover, Proposal, Adjust ($2M → $1.4M through chat and the budget control) and Evaluate (estimated reach, equity audit and board memo, with approval freezing the memo and run)
- Server adapter to the agent backend
- Tract map
