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

1. **Hero.** States the problem: Mississippi tracts with broadband and device gaps also show gaps in routine checkups. Shows the starter question "Where should I invest $2 million to improve digital healthcare access?" and a primary **Start planning** button that goes to `/dashboard` (sign-in first when signed out). Mark $2 million as a hypothetical grant budget.
2. **How it works.** Plan → Evaluate. Plan has four steps: Discover (ranked tracts and evidence), Allocate (wireline subsidies or cellular tablet kits within a budget), Equity (audit of the funded cohort against the covered Mississippi sample) and Proposal (cited board-ready draft with explicit approval). Evaluate compares approved targets with reported results.
3. **Atlas assistant.** One planning assistant that delegates to Evidence, Allocation, Equity and Proposal specialists. Budget edits in chat and in the budget control produce the same saved run.
4. **Scope.** 65 census tracts in six Mississippi counties: Leflore, Coahoma, Bolivar, Washington and Sunflower, plus Hinds as the urban comparator.
5. **Demo walkthrough.** Ask a funding question → compare two tracts → reduce the budget to $1.4 million → inspect equity → draft and approve a demo proposal → preview the simulated evaluation.
6. **Data and trust.** Sources (US Census ACS, FCC broadband coverage, CDC tract health utilization, facility registry and closures). Modeled, predicted, estimated and simulated values carry those labels. Model drivers are associations, not causes. Before-and-after changes are descriptive.
7. **Footer.** Project name, license (Apache 2.0) and a repository link.

## Out of scope for the pilot

Workspace views, Atlas chat, `/api/v1` operations beyond `/me`, roles and permissions, other sign-in providers, maps and Evaluate screens. They stay in the [PLAN.md backlog](PLAN.md#backlog).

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
6. Every figure on the page is labeled as hypothetical, modeled, predicted or simulated where that applies. No fixture number is presented as an observed result.
7. The page makes no causal or investment claims.
8. Signed out, `/dashboard` redirects to `/signin` and `/api/v1/me` returns `401` with the contract error body.
9. Signed in, `/dashboard` shows the user's name and `/api/v1/me` returns that user. **Sign out** ends the session, and `/dashboard` redirects again.
