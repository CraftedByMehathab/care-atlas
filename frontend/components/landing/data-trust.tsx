import { ValueLabel } from "@/components/value-label";
import { LandingSection } from "./landing-section";

const SOURCES = [
  {
    name: "Routine checkups and health measures",
    origin: "CDC PLACES census tract estimates",
    modeled: false,
  },
  {
    name: "Household internet, devices and income",
    origin: "US Census American Community Survey, five-year estimates",
    modeled: false,
  },
  {
    name: "Broadband coverage",
    origin: "Calibrated to FCC Broadband Data Collection benchmarks",
    modeled: true,
  },
  {
    name: "Active health facilities",
    origin: "CMS NPPES organizational records with HRSA shortage scores",
    modeled: false,
  },
  {
    name: "Facility closures",
    origin: "UNC Sheps Center rural closures and CMS NPPES records",
    modeled: false,
  },
];

const RULES = [
  "Modeled, predicted and estimated values carry that label where they appear.",
  "Model drivers describe associations in the data, not reasons a gap exists.",
  "Projections help compare options. They are not impact estimates.",
  "Demographic shares are used only for the equity audit, never for ranking.",
];

export function DataTrust() {
  return (
    <LandingSection
      id="data"
      title="Data and trust"
      lead="Every number in CareAtlas traces to a public source or a labeled model."
    >
      <div className="grid gap-8 lg:grid-cols-2">
        <ul className="flex flex-col gap-3">
          {SOURCES.map((source) => (
            <li key={source.name} className="rounded-lg bg-card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{source.name}</p>
                {source.modeled && <ValueLabel kind="Modeled" />}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {source.origin}
              </p>
            </li>
          ))}
        </ul>
        <ul className="flex list-inside list-disc flex-col gap-3">
          {RULES.map((rule) => (
            <li key={rule} className="text-muted-foreground">
              {rule}
            </li>
          ))}
        </ul>
      </div>
    </LandingSection>
  );
}
