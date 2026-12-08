/** Plain-language text for the agent's allocation reason codes. */
const REASONS: Record<string, string> = {
  modeled_unserved_bsl_priority:
    "Funded by priority: predicted checkup gap and the share of modeled unserved locations.",
  partial_budget_funding:
    "Partly funded: the budget ran out within this tract.",
  budget_below_unit_cost_or_exhausted:
    "Deferred: the budget ran out before this tract.",
  coverage_and_household_eligibility_unverified:
    "Conditional: cellular coverage and household eligibility are unverified, so the kit count is an upper bound.",
  no_modeled_unserved_bsl: "Ineligible: no modeled unserved locations.",
  invalid_modeled_bsl_counts:
    "Ineligible: the modeled location counts are inconsistent.",
  offline_tract_requires_connectivity:
    "Ineligible: households here have no internet service for a tablet to use.",
  missing_connectivity_or_device_signal:
    "Ineligible: no cellular-only or no-device households are recorded.",
};

export const reasonText = (codes: string[]) =>
  codes.map((code) => REASONS[code] ?? code.replaceAll("_", " ")).join(" ");
