Design a high-fidelity, clickable prototype of **CareAtlas**, a planning workspace for a Mississippi state broadband grants manager. The manager needs to decide which communities should receive broadband infrastructure subsidies or cellular tablet kits, explain the recommendation to a grant board, and assess whether approved investments improved healthcare access.

Use the [CareAtlas team playbook](https://github.com/CraftedByMehathab/care-atlas/blob/main/docs/careatlas-team-playbook.html) as the reference for scope, data and handoffs. If you can access the repository or an existing prototype, inspect it before designing. Use the existing data fields where possible so the engineering team can connect the interface to the deployed planner.

## Design the main workspace

Create a desktop-first workspace with persistent **Plan → Evaluate** navigation. Put a collapsible planning assistant beside the main workspace. The assistant should understand the selected tract and active scenario. Let users also change filters, open evidence and edit the budget directly. Keep those controls in sync with the assistant.

Start with a prompt such as **“Where should I invest $2 million to improve digital healthcare access?”** Treat $2 million as a hypothetical grant budget. Show the planning scope as **65 census tracts across six Mississippi counties**.

## Build the four Plan views first

1. **Discover.** Show a ranked, filterable tract table. Selecting a tract opens its predicted routine checkup gap in percentage points, up to three signed model drivers, relevant broadband and device evidence, and a recommended next step. Make two contrasting tracts easy to compare: one with an infrastructure barrier and one with a device barrier where cellular coverage still needs verification. Add a map if verified tract geometry is available. The table must support the complete workflow on its own.
2. **Allocate.** Make this the main demo screen. Let the manager change the budget from $2 million to $1.4 million and see which investments stay funded, become deferred or remain conditional, with a reason for each change. Show proposed spending, unallocated funds, the split between infrastructure and tablet kits, and estimated household reach where supported. Keep conditional candidates visibly distinct from funded projects.
3. **Equity.** Compare funded tracts with the full **covered Mississippi sample**. Show the cohorts, denominators and percentage-point differences. Include a readable unavailable state for missing or empty cohorts. Present the audit as a review of the allocation after it was calculated.
4. **Proposal.** Create a board-ready draft tied to the selected scenario. Include the recommended investments, rationale, trade-offs, equity findings and outstanding verification. Make citations and assumptions easy to inspect. Add an explicit **Approve demo proposal** action that freezes the proposal version, allocation run, KPI baselines and targets and opens Evaluate.

## Prototype Evaluate after the live Plan workflow

Create a single evaluation workspace with **Performance**, **Healthcare Outcomes**, **Equity Outcomes** and **Recommendations** views. Keep the selected approved proposal and reporting window visible. Show baseline, target, reported result, variance, unit and source. Make delivery (locations connected or devices distributed), adoption (active subscriptions or devices), and outcomes (telehealth use or routine checkup gaps) easy to distinguish.

Use a separate, clearly labeled **Simulated** fixture for the hackathon. At 90 days, show 30 active households out of 50 enrolled, or 60% against an 80% target. Display the −20 percentage-point variance and recommend investigating coverage and onboarding before the next scenario. Show healthcare outcomes as pending until compatible follow-up observations arrive. Explain the cohort and denominator behind each equity comparison and surface unavailable results when comparisons are unsupported. Before-and-after changes are descriptive. A causal impact claim requires a defensible comparison design.

Use the same planning assistant throughout. The Performance Evaluator is a capability of the existing orchestrator. It reads the approved snapshot and aggregate results, uses code for calculations, and explains findings and proposed improvements. Link a revised planning scenario back to its evaluation.

## Make the evidence easy to read

Use a calm, modern public-sector visual style with deep teal, light neutral surfaces, accessible contrast and readable tables. Keep the budget, geography and selected scenario visible. Put detailed methodology behind an evidence drawer or inline disclosure.

Label modeled broadband estimates, predicted checkup gaps, estimates of reach and simulated outcomes at the point of use. Describe model drivers as associations. Flag cellular coverage and grant eligibility when they require verification. Include loading, empty, unavailable-data and failed-recalculation states.

## Deliverables

Deliver a clickable prototype and a short handoff that maps each screen to its data inputs and identifies any fixture values. The prototype should support this walkthrough in under three minutes:

**Ask a funding question → compare two tracts → reduce the budget to $1.4 million → inspect equity → draft and approve a demo proposal → preview the simulated evaluation.**

Prioritize the four Plan views and the budget-change interaction. Add maps and the Evaluate preview once the live Plan path works end to end. In Antigravity, inspect the repository and preserve its existing planning interfaces where possible. Keep evaluation fixtures separate from live data and verify the complete walkthrough before handoff.
