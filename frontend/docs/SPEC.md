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
| `/dashboard` | Protected placeholder: "The planning workspace is coming next", the signed-in user's name, and **Sign out** |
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

Workspace views, Atlas chat, `/api/v1` operations beyond `/me`, roles and permissions, other sign-in providers, maps and the four workspace steps. They stay in the [PLAN.md backlog](PLAN.md#backlog).

## Authentication

- Auth.js with Google as the only provider. The Prisma adapter stores users, accounts and sessions in PostgreSQL.
- Sessions are database sessions with an HTTP-only cookie. Signing out deletes the session row.
- Signed-out requests to `/dashboard` redirect to `/signin` and come back after sign-in.
- Signed-out requests to `/api/v1/*` return `401` with the contract error body: `{"error":{"code":"unauthenticated","message":"…","retryable":false,"request_id":"…"}}`.
- `GET /api/v1/me` returns the signed-in user's `id`, `name` and `email`.
- The landing page stays public and shows **Sign in** or the user's name in the header.

## Acceptance criteria

1. `/` renders all seven sections in order, and **Start planning** navigates to `/dashboard`.
2. `/dashboard` renders the placeholder for a signed-in user and links back to `/`.
3. The layout works at 375 px, 768 px and 1280 px widths with no horizontal scroll.
4. Light and dark mode follow `prefers-color-scheme` using brand tokens only.
5. Keyboard navigation reaches every link and button, with visible focus. Lighthouse accessibility score is at least 95.
6. Every figure on the page is labeled as hypothetical, illustrative, modeled, predicted or estimated where that applies. No fixture number is presented as an observed result.
7. The page makes no causal or investment claims.
8. Signed out, `/dashboard` redirects to `/signin` and `/api/v1/me` returns `401` with the contract error body.
9. Signed in, `/dashboard` shows the user's name and `/api/v1/me` returns that user. **Sign out** ends the session, and `/dashboard` redirects again.
10. Every page shows the site header: the CareAtlas wordmark linking to `/`, links to the landing sections (from tablet width up), and **Sign in** when signed out or the user's name linking to `/dashboard` when signed in. Each section link scrolls its section heading into view below the header.
