import { ValueLabel } from "@/components/value-label";
import { LandingSection } from "./landing-section";

const STEPS = [
  {
    name: "Discover",
    text: "Find the areas where funding is needed most, with the broadband, device and checkup evidence for each tract.",
  },
  {
    name: "Proposal",
    text: "Atlas, the planning assistant, proposes how to split the budget between wireline subsidies and cellular tablet kits, with a reason for each tract.",
  },
  {
    name: "Adjust",
    text: "Try different amounts in different areas, in chat or with the budget control. Every change saves a new run you can return to.",
  },
  {
    name: "Evaluate",
    text: "Each change updates the projected reports: estimated reach, the equity audit and a board memo, so you can compare options before deciding.",
    estimated: true,
  },
];

export function HowItWorks() {
  return (
    <LandingSection
      id="how-it-works"
      title="How it works"
      lead="Start from the evidence, take Atlas's suggestion as a first draft and shape it until the projections fit your goals."
    >
      <ol className="grid list-inside list-decimal gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step) => (
          <li
            key={step.name}
            className="rounded-lg bg-card p-5 font-medium marker:font-mono marker:text-citation"
          >
            {step.name}
            {step.estimated && <ValueLabel kind="Estimated" className="ml-2" />}
            <p className="mt-2 text-sm font-normal text-muted-foreground">
              {step.text}
            </p>
          </li>
        ))}
      </ol>
    </LandingSection>
  );
}
