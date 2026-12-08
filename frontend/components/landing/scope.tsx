import { LandingSection } from "./landing-section";

const COUNTIES = ["Leflore", "Coahoma", "Bolivar", "Washington", "Sunflower"];

export function Scope() {
  return (
    <LandingSection
      id="scope"
      title="Scope"
      lead="The pilot covers 65 census tracts across six Mississippi counties."
    >
      <ul className="flex flex-wrap gap-3">
        {COUNTIES.map((county) => (
          <li key={county} className="rounded-lg bg-card px-4 py-3 font-medium">
            {county} County
          </li>
        ))}
        <li className="rounded-lg bg-card px-4 py-3">
          <span className="font-medium">Hinds County</span>
          <span className="text-muted-foreground"> · urban comparator</span>
        </li>
      </ul>
    </LandingSection>
  );
}
