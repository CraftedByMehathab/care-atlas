/**
 * The fixture backend's stand-in for an Atlas turn. It recognizes a budget
 * change or a question about the selected tract, calls the same allocation
 * operation as the budget control, and emits ADK-shaped events so the real
 * event translation runs on them. CAREATLAS_FIXTURE_TURN_DELAY_MS sets the
 * pause between events (default 250).
 */
import type {
  AllocationArtifact,
  DiscoveryArtifact,
} from "@/lib/backend/artifacts";
import type { SessionRef, TurnContext } from "@/lib/backend/types";
import type { AdkEvent } from "@/lib/event-translation";
import { dollarsToCents, formatPp, formatUsd } from "@/lib/money";

export interface TurnOperations {
  allocate(
    ref: SessionRef,
    discoveryUri: string,
    cents: number,
  ): Promise<string>;
  readJson<T>(ref: SessionRef, uri: string): Promise<T>;
  discoveryUri(ref: SessionRef): Promise<string>;
}

const pause = () =>
  new Promise((resolve) =>
    setTimeout(
      resolve,
      Number(process.env.CAREATLAS_FIXTURE_TURN_DELAY_MS ?? 250),
    ),
  );

/**
 * Finds a budget in "$1.4 million", "1.4M" or "$1,400,000". A bare number
 * such as "1400000" counts only when the message mentions the budget, so
 * "tract 9501" or a GEOID is never read as an amount.
 */
export function budgetInMessage(text: string): number | null {
  const millions = /\$?\s*(\d+)(?:\.(\d{1,6}))?\s*(?:million|m)\b/i.exec(text);
  if (millions) {
    return (
      Number(millions[1]) * 100_000_000 +
      Number((millions[2] ?? "").padEnd(6, "0")) * 100
    );
  }
  const dollars = /\$\s*([\d,]+(?:\.\d{1,2})?)/.exec(text);
  if (dollars) return dollarsToCents(dollars[1]);
  const bare = /\bbudget\b/i.test(text)
    ? /\b(\d{1,9}(?:\.\d{1,2})?)\b/.exec(text)
    : null;
  return bare ? dollarsToCents(bare[1]) : null;
}

const specialistCall = (name: string): AdkEvent => ({
  author: "atlas",
  content: { parts: [{ function_call: { name } }] },
});

async function budgetAnswer(
  ref: SessionRef,
  cents: number,
  ops: TurnOperations,
) {
  const uri = await ops.allocate(ref, await ops.discoveryUri(ref), cents);
  const run = await ops.readJson<AllocationArtifact>(ref, uri);
  const funded = run.rows.filter((row) => row.status === "funded");
  const tablets = run.rows
    .filter((row) => row.status === "conditional")
    .reduce((sum, row) => sum + row.candidate_units, 0);
  const text =
    `I saved a new allocation at ${formatUsd(cents)}. It funds wireline subsidies in ` +
    `${funded.length} tracts for ${formatUsd(run.proposed_cents)}, leaving ` +
    `${formatUsd(run.remaining_cents)}. Up to ${tablets.toLocaleString("en-US")} tablet kits ` +
    `stay conditional, because coverage and household eligibility are unverified.`;
  return { uri, text };
}

async function tractAnswer(
  ref: SessionRef,
  geoid: string,
  ops: TurnOperations,
) {
  const discovery = await ops.readJson<DiscoveryArtifact>(
    ref,
    await ops.discoveryUri(ref),
  );
  const tract = discovery.rows.find((row) => row.geoid === geoid);
  if (!tract) return `Tract ${geoid} is outside the 65 covered tracts.`;
  const drivers = tract.drivers
    .map(
      (d) =>
        `${d.feature.replaceAll("_", " ")} (${formatPp(d.signed_contribution_pp)})`,
    )
    .join(", ");
  const observed =
    tract.observed_gap_pp === null
      ? "unavailable"
      : formatPp(tract.observed_gap_pp);
  const predicted =
    tract.predicted_gap_pp === null
      ? "unavailable"
      : formatPp(tract.predicted_gap_pp);
  return (
    `Tract ${geoid} in ${tract.county_name} County has an observed checkup gap of ${observed} ` +
    `and a predicted gap of ${predicted} (Predicted, from the fixture stand-in model). ` +
    `The strongest associated drivers are ${drivers}. These are associations, not causes.`
  );
}

/** One scripted turn. With `fail`, the turn breaks after its first event. */
export async function* fixtureTurn(
  ref: SessionRef,
  text: string,
  context: TurnContext,
  ops: TurnOperations,
  fail: boolean,
): AsyncGenerator<AdkEvent> {
  const cents = budgetInMessage(text);
  let answer: string;
  if (cents !== null) {
    yield specialistCall("allocation");
    await pause();
    if (fail) {
      yield {
        error_message: "The fixture backend simulated an upstream failure.",
      };
      return;
    }
    const saved = await budgetAnswer(ref, cents, ops);
    yield {
      author: "allocation",
      actions: { state_delta: { last_allocation_uri: saved.uri } },
    };
    answer = saved.text;
  } else if (context.geoid) {
    yield specialistCall("discovery");
    await pause();
    answer = await tractAnswer(ref, context.geoid, ops);
  } else {
    answer =
      "I can change the budget or explain the selected tract. For example: " +
      "“Change the budget to $1.4 million.”";
  }
  for (const chunk of answer.match(/.{1,60}(\s|$)/g) ?? [answer]) {
    await pause();
    yield {
      author: "atlas",
      partial: true,
      content: { parts: [{ text: chunk }] },
    };
  }
  yield { author: "atlas", content: { parts: [{ text: answer }] } };
}
