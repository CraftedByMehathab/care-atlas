import Link from "next/link";
import type { ReactNode } from "react";
import { LANDING_SECTIONS } from "@/lib/landing-sections";

/** The header on every page. `account` is the Sign in link or the user's name. */
export function SiteHeader({ account }: { account: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background">
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-6 px-6">
        <Link
          href="/"
          className="rounded-md font-heading text-lg font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          CareAtlas
        </Link>
        <nav aria-label="Sections" className="hidden flex-1 md:block">
          <ul className="flex items-center gap-5 text-sm">
            {LANDING_SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <Link
                  href={`/#${id}`}
                  className="rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {account}
      </div>
    </header>
  );
}
