Design a high-fidelity, clickable prototype of **CareAtlas**, a planning workspace for a Mississippi state broadband grants manager. The manager needs to decide which communities should receive broadband infrastructure subsidies or cellular tablet kits, explain the recommendation to a grant board, and show how an approved plan could be tracked.

Use the [CareAtlas team playbook](https://github.com/CraftedByMehathab/care-atlas/blob/main/docs/careatlas-team-playbook.html) as the reference for scope, data and handoffs. If you can access the repository or an existing prototype, inspect it before designing. Use the existing data fields where possible so the engineering team can connect the interface to the deployed planner.

## Design the main workspace

Create a desktop-first workspace with persistent **Plan → Implement → Evaluate** navigation. Put a collapsible planning assistant beside the main workspace. The assistant should understand the selected tract and active scenario. Let users also change filters, open evidence and edit the budget directly. Keep those controls in sync with the assistant.

Start with a prompt such as **“Where should I invest $2 million to improve digital healthcare access?”** Treat $2 million as a hypothetical grant budget. Show the planning scope as **65 census tracts across six Mississippi counties**.

## Build the four Plan views first

1. **Discover.** Show a ranked, filterable tract table. Selecting a tract opens its predicted routine checkup gap in percentage points, up to three signed model drivers, relevant broadband and device evidence, and a recommended next step. Make two contrasting tracts easy to compare: one with an infrastructure barrier and one with a device barrier where cellular coverage still needs verification. Add a map if verified tract geometry is available. The table must support the complete workflow on its own.
2. **Allocate.** Make this the main demo screen. Let the manager change the budget from $2 million to $1 million and see which investments stay funded, become deferred or remain conditional, with a reason for each change. Show proposed spending, unallocated funds, the split between infrastructure and tablet kits, and estimated household reach where supported. Keep conditional candidates visibly distinct from funded projects.
3. **Equity.** Compare funded tracts with the full **covered Mississippi sample**. Show the cohorts, denominators and percentage-point differences. Include a readable unavailable state for missing or empty cohorts. Present the audit as a review of the allocation after it was calculated.
4. **Proposal.** Create a board-ready draft tied to the selected scenario. Include the recommended investments, rationale, trade-offs, equity findings and outstanding verification. Make citations and assumptions easy to inspect. Add an explicit **Approve demo proposal** action that freezes the scenario and opens Implement.

## Preview the rest of the lifecycle

- **Implement.** Show an action plan linked to the approved demo proposal, with owners, milestones, planned versus example spending, and blockers. One consolidated screen is enough.
- **Evaluate.** Show target versus example results, with a clear **Simulated** label. Use an activation target of 80% and an example result of 60% to demonstrate a 20-percentage-point shortfall, an assigned follow-up action and a path back to a new planning scenario. Show healthcare outcomes as pending where observations are unavailable.

## Make the evidence easy to read

Use a calm, modern public-sector visual style with deep teal, light neutral surfaces, accessible contrast and readable tables. Keep the budget, geography and selected scenario visible. Put detailed methodology behind an evidence drawer or inline disclosure.

Label modeled broadband estimates, predicted checkup gaps, estimates of reach and simulated outcomes at the point of use. Describe model drivers as associations. Flag cellular coverage and grant eligibility when they require verification. Include loading, empty, unavailable-data and failed-recalculation states.

## Deliverables

Deliver a clickable prototype and a short handoff that maps each screen to its data inputs and identifies any fixture values. The prototype should support this walkthrough in under three minutes:

**Ask a funding question → compare two tracts → reduce the budget → inspect equity → draft a proposal → preview simulated implementation and evaluation.**

Prioritize the four Plan views and the budget-change interaction. Add maps and lifecycle polish once that path works end to end.
