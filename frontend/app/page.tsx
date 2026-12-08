import { AtlasAssistant } from "@/components/landing/atlas-assistant";
import { DataTrust } from "@/components/landing/data-trust";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Scope } from "@/components/landing/scope";
import { SiteFooter } from "@/components/landing/site-footer";
import { Walkthrough } from "@/components/landing/walkthrough";

export default function HomePage() {
  return (
    <>
      <main id="main" className="flex-1">
        <Hero />
        <HowItWorks />
        <AtlasAssistant />
        <Scope />
        <Walkthrough />
        <DataTrust />
      </main>
      <SiteFooter />
    </>
  );
}
