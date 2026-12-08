import Link from "next/link";
import { IconArrowRight } from "@tabler/icons-react";
import { buttonVariants } from "@/components/ui/button";
import { ValueLabel } from "@/components/value-label";
import { AllocationPreview } from "./allocation-preview";

export function Hero() {
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-12 px-6 pt-16 pb-16 md:pt-24 lg:grid-cols-[1.1fr_1fr] lg:items-center">
      <div className="flex flex-col gap-6">
        <p className="text-sm font-semibold text-citation">CareAtlas</p>
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance md:text-5xl">
          Plan broadband and device grants around healthcare access
        </h1>
        <p className="max-w-prose text-lg text-muted-foreground">
          In parts of Mississippi, census tracts with weak broadband and few
          connected devices also report fewer routine checkups. CareAtlas helps
          a state broadband grants manager compare wireline subsidies with
          cellular tablet kits, compare projected reach and equity before
          explaining the choice to a grant board.
        </p>
        <figure className="flex flex-col gap-3 rounded-lg bg-card p-5">
          <blockquote className="font-heading text-xl font-medium">
            “Where should I invest $2 million to improve digital healthcare
            access?”
          </blockquote>
          <figcaption className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ValueLabel kind="Hypothetical" />
            The $2 million budget is a hypothetical grant for the demo.
          </figcaption>
        </figure>
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
            Start planning
            <IconArrowRight aria-hidden />
          </Link>
          <Link
            href="#how-it-works"
            className={buttonVariants({
              size: "lg",
              variant: "outline",
              className: "bg-card",
            })}
          >
            See how it works
          </Link>
        </div>
      </div>
      <AllocationPreview />
    </section>
  );
}
