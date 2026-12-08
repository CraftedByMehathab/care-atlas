import { LandingSection } from "./landing-section";

const SPECIALISTS = [
  {
    name: "Evidence",
    text: "Looks up tract evidence and model drivers, with model and snapshot IDs.",
  },
  {
    name: "Allocation",
    text: "Applies eligibility rules, ranking and budget caps in code, not in the model.",
  },
  {
    name: "Equity",
    text: "Compares the funded cohort with the covered Mississippi sample after allocation.",
  },
  {
    name: "Proposal",
    text: "Writes a cited draft from a single saved allocation and audit.",
  },
];

export function AtlasAssistant() {
  return (
    <LandingSection
      id="atlas"
      title="Atlas, the planning assistant"
      lead="Ask Atlas a question about the selected scenario or tract. It hands focused tasks to four specialists and returns one answer."
    >
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SPECIALISTS.map((specialist) => (
          <li key={specialist.name} className="rounded-lg bg-card p-5">
            <p className="font-medium">{specialist.name}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {specialist.text}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-6 max-w-2xl text-muted-foreground">
        Changing the budget in chat or with the budget control runs the same
        allocation and saves a new run. Earlier runs stay available.
      </p>
    </LandingSection>
  );
}
