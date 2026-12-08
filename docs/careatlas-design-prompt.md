Design a high-fidelity, clickable prototype of **CareAtlas**, a planning workspace for a Mississippi state broadband grants manager. The manager needs to decide which communities should receive broadband infrastructure subsidies or cellular tablet kits, and evaluate the projected reach and equity of each option before explaining the recommendation to a grant board.

Use the [CareAtlas team playbook](https://github.com/CraftedByMehathab/care-atlas/blob/main/docs/careatlas-team-playbook.html) as the reference for scope, data and handoffs. If you can access the repository or an existing prototype, inspect it before designing. Use the existing data fields where possible so the engineering team can connect the interface to the deployed planner.

## Design the main workspace

Create a desktop-first workspace with persistent **Discover → Proposal → Adjust → Evaluate** navigation. Put a collapsible planning assistant beside the main workspace. The assistant should understand the selected tract and active scenario. Let users also change filters, open evidence and edit the budget directly. Keep those controls in sync with the assistant.

Start with a prompt such as **“Where should I invest $2 million to improve digital healthcare access?”** Treat $2 million as a hypothetical grant budget. Show the planning scope as **65 census tracts across six Mississippi counties**.

## Build the four steps

1. **Discover.** Find the areas that need funding. Show a ranked, filterable tract table. Selecting a tract opens its predicted routine checkup gap in percentage points, up to three signed model drivers, relevant broadband and device evidence, and a recommended next step. Make two contrasting tracts easy to compare: one with an infrastructure barrier and one with a device barrier where cellular coverage still needs verification. Add a map if verified tract geometry is available. The table must support the complete workflow on its own.
2. **Proposal.** Atlas proposes how to split the budget between wireline subsidies and cellular tablet kits. Show each tract as funded, conditional, deferred or ineligible with a reason. Keep conditional candidates visibly distinct from funded projects.
3. **Adjust.** Make this the main demo screen. Let the manager try different amounts across areas, in chat or with the budget control, for example changing the budget from $2 million to $1.4 million. Show which investments stay funded, become deferred or remain conditional, with a reason for each change. Each accepted change saves a new run, and earlier runs stay available.
4. **Evaluate.** Every change refreshes the projected reports for the selected run: proposed spending, unallocated funds, the split between infrastructure and tablet kits, estimated household reach where supported, and the equity audit comparing funded tracts with the full **covered Mississippi sample** (cohorts, denominators and percentage-point differences, with a readable unavailable state for missing or empty cohorts). Include a board-ready memo with the recommended investments, rationale, trade-offs, equity findings and outstanding verification, with citations and assumptions easy to inspect. An explicit **Approve** action freezes the memo version and its run. Label every projection as an estimate. Tracking results after approval is out of scope.

## Make the evidence easy to read

Use a calm, modern public-sector visual style with deep teal, light neutral surfaces, accessible contrast and readable tables. Keep the budget, geography and selected scenario visible. Put detailed methodology behind an evidence drawer or inline disclosure.

Label modeled broadband estimates, predicted checkup gaps and estimates of reach at the point of use. Describe model drivers as associations. Flag cellular coverage and grant eligibility when they require verification. Include loading, empty, unavailable-data and failed-recalculation states.

## Deliverables

Deliver a clickable prototype and a short handoff that maps each screen to its data inputs and identifies any fixture values. The prototype should support this walkthrough in under three minutes:

**Discover two contrasting tracts → review Atlas's proposal for $2 million → adjust the budget to $1.4 million → evaluate the projected reach, equity audit and board memo.**

Prioritize the four steps and the budget-change interaction. Add maps once the live four-step path works end to end. In Antigravity, inspect the repository and preserve its existing planning interfaces where possible. Keep fixture values separate from live data and verify the complete walkthrough before handoff.
