# Spec: public landing page (pilot)

The pilot is a public product page that explains CareAtlas and leads to the planner, plus Google sign-in that protects the planner. The planning workspace is not part of the pilot. See [PLAN.md](PLAN.md) for phases and [STATUS.md](STATUS.md) for progress.

## Audience

- Grant board members and state broadband office staff deciding whether to use CareAtlas
- Hackathon judges who need the idea, scope and demo path in under a minute

## Routes

| Route | Purpose |
|---|---|
| `/` | Landing page |
| `/signin` | Sign in with Google. Returns to the page that asked for sign-in. |
| `/dashboard` | Protected. In the pilot, a placeholder; Phase 4 replaced it with the scenario list (see the workspace spec). It shows the signed-in user's name and **Sign out**. |
| `/api/v1/*` | Protected. Only `GET /api/v1/me` exists in the pilot. |

## Landing page sections

1. **Hero.** States the problem: Mississippi tracts with broadband and device gaps also show gaps in routine checkups. Shows the starter question "Where should I invest $2 million to improve digital healthcare access?" and a primary **Start planning** button that goes to `/dashboard` (sign-in first when signed out). Mark $2 million as a hypothetical grant budget. Beside the copy, an **illustrative product preview**: a small HTML mock of the Adjust step at a hypothetical $1.4 million budget with one funded, one conditional and one deferred row and a reason for each. It is labeled "Illustrative" and uses no real tract data.
2. **How it works.** Four steps in order: **Discover** the areas that need funding. **Proposal**: Atlas proposes a funding split between wireline subsidies and tablet kits. **Adjust**: the user changes amounts across areas, in chat or with the budget control. **Evaluate**: each change updates the projected reports (estimated reach, equity audit and board memo) so the user can compare options. Projected values carry the Estimated label.
3. **Atlas assistant.** One planning assistant backed by Discovery, Allocation and Proposal. Allocation produces the equity audit and Proposal drafts the board memo. Budget edits in chat and in the budget control produce the same saved run.
4. **Scope.** 65 census tracts in six Mississippi counties: Leflore, Coahoma, Bolivar, Washington and Sunflower, plus Hinds as the urban comparator.
5. **Demo walkthrough.** Discover two contrasting tracts → review Atlas's proposal for $2 million → adjust the budget to $1.4 million → evaluate projected reach, equity and the board memo.
6. **Data and trust.** Sources: CDC PLACES tract health estimates, US Census ACS 5-Year household connectivity and devices, broadband coverage **modeled** from FCC Broadband Data Collection benchmarks, CMS NPPES facility records with HRSA shortage scores, and rural closures from the UNC Sheps Center and CMS NPPES. Modeled, predicted and estimated values carry those labels. Model drivers are associations, not causes. Projections are for comparing options, not impact estimates.
7. **Footer.** Project name, license (Apache 2.0) and a link to https://github.com/CraftedByMehathab/care-atlas.

The only figures on the page are scope facts (65 tracts, six counties, five sources) and the hypothetical $2 million and $1.4 million budgets. Health and broadband statistics wait until the data owner signs off.

## Out of scope for the pilot

Workspace views, Atlas chat, `/api/v1` operations beyond `/me`, roles and permissions, other sign-in providers, maps and the four workspace steps. The workspace is specified [below](#spec-planning-workspace-phase-4).

## Authentication

- Auth.js with Google as the only provider. The Prisma adapter stores users, accounts and sessions in PostgreSQL.
- Sessions are database sessions with an HTTP-only cookie. Signing out deletes the session row.
- Signed-out requests to `/dashboard` redirect to `/signin` and come back after sign-in.
- Signed-out requests to `/api/v1/*` return `401` with the contract error body: `{"error":{"code":"unauthenticated","message":"…","retryable":false,"request_id":"…"}}`.
- `GET /api/v1/me` returns the signed-in user's `id`, `name` and `email`.
- The landing page stays public and shows **Sign in** or the user's name in the header.

## Acceptance criteria

1. `/` renders all seven sections in order, and **Start planning** navigates to `/dashboard`.
2. `/dashboard` renders for a signed-in user, shows their name and links back to `/`.
3. The layout works at 375 px, 768 px and 1280 px widths with no horizontal scroll.
4. Light and dark mode follow `prefers-color-scheme` using brand tokens only.
5. Keyboard navigation reaches every link and button, with visible focus. Lighthouse accessibility score is at least 95.
6. Every figure on the page is labeled as hypothetical, illustrative, modeled, predicted or estimated where that applies. No fixture number is presented as an observed result.
7. The page makes no causal or investment claims.
8. Signed out, `/dashboard` redirects to `/signin` and `/api/v1/me` returns `401` with the contract error body.
9. Signed in, `/dashboard` shows the user's name and `/api/v1/me` returns that user. **Sign out** ends the session, and `/dashboard` redirects again.
10. Every page shows the site header: the CareAtlas wordmark linking to `/`, links to the landing sections (from tablet width up), and **Sign in** when signed out or the user's name linking to `/dashboard` when signed in. Each section link scrolls its section heading into view below the header.

# Spec: planning workspace (Phase 4)

The pilot above is live. The workspace replaces the `/dashboard` placeholder. A signed-in planner moves through **Discover → Proposal → Adjust → Evaluate** for the covered Mississippi sample, with Atlas beside every step.

## Sources of truth

| Data | Source | Access |
|---|---|---|
| Conversation, evidence, saved allocation runs, equity audit, board memo and exports | Atlas on Google Agent Runtime (`agent/care_atlas`, deployment `careatlas-dev`) | Managed sessions and streamed events. Saved results are immutable artifacts (`careatlas://artifact/…`) in Cloud Storage with Firestore manifests. |
| Tract shapes, facilities and closures for the map | Cloud Run GIS server (`care-atlas-ms-track2`, `GET /api/gis/map-data`) | Read-only. The workspace ignores its grant buckets, allocations and chat, so every figure about funding comes from Atlas. |

Until the live connection (PLAN.md 4f), a fixture backend stands in for both: the agent's allocation and memo rules on recorded tract data, with stand-in predictions from model `fixture-ols-ms65-v1`. The workspace says **Fixture data** on every run and names that model with the evidence.

The browser calls only `/api/v1`. Next.js route handlers sign in the user, call both backends with the frontend's service account, and follow the [frontend–backend contract](../../docs/frontend-backend-contract.md). Agent sessions use the signed-in user's ID, so no planner sees another planner's conversation or runs.

## Routes

| Route | Purpose |
|---|---|
| `/dashboard` | Lists the planner's scenarios and opens or creates one |
| `/dashboard/[scenarioId]` | The workspace. `?step=` selects Discover, Proposal, Adjust or Evaluate, and `?run=` and `?tract=` keep the selection in the URL. |
| `/api/v1/*` | The contract operations, behind sign-in, plus `GET /api/v1/scenarios` (the planner's scenarios with their run history) and `GET /api/v1/map` (tract shapes, facilities and closures) |

## Steps

1. **Discover.** A map and a ranked table of the 65 covered tracts. Selecting a tract opens its evidence: observed and predicted gap, up to three signed drivers, recommendation, verification status and cited sources. Predicted values say Predicted, modeled broadband says Modeled.
2. **Proposal.** Atlas's first allocation for the scenario budget ($2 million by default), saved as the first run: rows by tract and intervention with status and reason, proposed and remaining totals.
3. **Adjust.** The planner changes the budget with the budget control or in chat. Both make one saved run through the same allocation operation. The table shows the selected run, and earlier runs stay readable. A tablet kit in a tract with unverified coverage stays conditional and says why.
4. **Evaluate.** For the selected run: spending by intervention, estimated household reach (or why it is unavailable), the equity audit with denominators and percentage-point differences, and the board memo with PDF and CSV downloads. Projections carry the Estimated label. **Approve** freezes the memo version and its run. Tracking results after approval is out of scope.

**Atlas panel.** Collapsible on every step. It sends the selected scenario, run and tract with each message, streams Atlas's answer and specialist progress, and follows `run_saved` to the new run.

## Acceptance criteria

11. A signed-in planner can create a scenario, return to it later and see only their own scenarios. Another user's scenario or run ID returns `404`.
12. Discover shows all 65 tracts on the map and in the table. A tract's evidence matches what Atlas cites for the same GEOID and snapshot.
13. The first run at $2 million and a change to $1.4 million produce the same rows and totals whether made through the budget control or chat. Funded costs plus remaining equal the budget.
14. Each accepted edit saves a new run. The previous run stays readable, and the memo, audit and reports always name the run they describe.
15. A dropped chat stream resumes without a second allocation. A stale edit returns `409` and shows the newer run.
16. An empty funded cohort shows the audit as unavailable with its reason. An upstream failure keeps the last saved run on screen and offers a retry.
17. Approve freezes the memo version and run. A later edit leaves the approved memo unchanged.
18. Every figure from a model or projection carries its label. Criteria 3, 4, 5 and 7 hold on every workspace view.
