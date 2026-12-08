# Status

**Current phase:** Phase 2 (site header and navigation) is done. Phase 3 (polish and deploy) is next.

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
| 2026-12-08 | Before the backend is ready, Next.js route handlers under `/api/v1` will serve contract fixtures. |
| 2026-12-08 | The brand uses the shadcn preset with deep teal in place of cyan. |
| 2026-12-08 | Preset `b312zq0EXg` now resolves to style Sera with Mist neutrals and an emerald primary, not Rhea, Stone and Cyan as BRAND.md recorded. The tokens and fonts in `globals.css` were set by hand to BRAND.md. |
| 2026-12-08 | No `src/` folder: `app/`, `components/`, `lib/`, `auth.ts` and `proxy.ts` sit at the top of `frontend/`. |
| 2026-12-08 | Node 24 and local Postgres on port 5433. |
| 2026-12-08 | The project standard is four steps: **Discover → Proposal → Adjust → Evaluate**. Evaluate means projected reports for the selected run (estimated reach, spending split, equity audit, board memo). Tracking results after approval is out of scope. It is defined in the root AGENTS.md and applied to the playbook, design brief, project handoff and frontend docs. |
| 2026-12-08 | Buttons use a small radius and sentence case instead of the preset's square, uppercase style, to match BRAND.md. |
| 2026-12-08 | Phase 1 hero uses an illustrative Allocate preview with no real data. The page shows only scope facts and hypothetical budgets. The footer links to github.com/CraftedByMehathab/care-atlas. |
| 2026-12-08 | `rolldown` is a direct dev dependency. Without it, npm 11 left Rolldown's platform binaries out of the lockfile and Vitest failed after a reinstall. |
| 2026-12-08 | `npm audit` reports a high-severity advisory in `effect`, used by the Prisma 7 CLI's config loader (dev only, not bundled into the app). Its fix downgrades Prisma to 6, so it is accepted until Prisma ships a patched release. |

| 2026-12-08 | One site header in the root layout on every page, including `/signin`. The account slot is the only part that reads the session, inside `<Suspense>`. |
| 2026-12-08 | `/` is now partially prerendered: a static shell with the header and sections, and the account link streamed at request time. This replaces the Phase 1 "static" check. |
| 2026-12-08 | Section links are hidden below the `md` breakpoint, with no mobile menu. The hero's **See how it works** link leads into the page on phones. |
| 2026-12-08 | The header shows the user's name linking to `/dashboard`. Sign out stays on the dashboard. |
| 2026-12-08 | Run npm through `nvm use` (Node 24). On Node 22, Vitest's jsdom fails to load with `ERR_REQUIRE_ESM`. |

## Open questions

- Project domain for deployment
- The frontend–backend contract still describes the post-approval Evaluate fixture and KPI targets and names views Allocate and Equity. Review with the backend owner to align it with the four steps.
- "Proposal" names both step 2 (Atlas's funding proposal) and the specialist that writes the board memo. Consider renaming the specialist, for example to Memo, with the backend owner.
- Who owns the Cloud Run service and project for the frontend
- Who creates the Google OAuth client (needed for the manual sign-in check), and whether sign-in is limited to an allowlist of emails or domains
- The root agent guide puts scenario runs and approvals in Firestore. Confirm with the backend owner that PostgreSQL holds only auth data, or agree to move those records to it.
