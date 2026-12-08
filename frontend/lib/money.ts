/** Integer-cent money: parsing budgets and formatting amounts as BRAND.md asks. */

/** The agent's upper bound: `planning.budget_to_cents` accepts at most $100,000,000. */
export const MAX_BUDGET_CENTS = 10_000_000_000;

/**
 * Parses a USD amount such as "1,400,000" or "1400000.50" to cents without
 * floating point. Returns null for anything malformed, negative or too large.
 */
export function dollarsToCents(input: string): number | null {
  const match = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(
    input.trim(),
  );
  if (!match) return null;
  const whole = Number(match[1].replaceAll(",", ""));
  const cents = whole * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= MAX_BUDGET_CENTS ? cents : null;
}

/** $1,400,000 for tables; cents shown only when the amount has them. */
export function formatUsd(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** $2.0M in summaries. Amounts under a million use the table format. */
export function formatUsdShort(cents: number) {
  const dollars = cents / 100;
  if (dollars < 1_000_000) return formatUsd(cents);
  return `$${(dollars / 1_000_000).toFixed(1)}M`;
}

/** +4.2 pp or −20 pp, with a true minus sign. */
export function formatPp(value: number) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(1)} pp`;
}

export function formatShare(value: number) {
  return `${Math.round(value * 100)}%`;
}
