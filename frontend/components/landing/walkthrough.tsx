import { LandingSection } from "./landing-section";

const STEPS = [
  "Discover two contrasting tracts",
  "Review Atlas's proposal for $2 million",
  "Adjust the budget to $1.4 million",
  "Evaluate projected reach, equity and the board memo",
];

export function Walkthrough() {
  return (
    <LandingSection
      id="walkthrough"
      title="Demo walkthrough"
      lead="The demo follows the four steps with one hypothetical budget."
    >
      <ol className="grid list-inside list-decimal gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step) => (
          <li
            key={step}
            className="rounded-lg bg-card p-5 font-medium marker:font-mono marker:text-citation"
          >
            {step}
          </li>
        ))}
      </ol>
    </LandingSection>
  );
}
