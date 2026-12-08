import type { ReactNode } from "react";

/** One landing page section: an anchor id, an h2 and a short lead paragraph. */
export function LandingSection({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 py-16 md:py-20"
    >
      <h2
        id={`${id}-title`}
        className="font-heading text-2xl font-semibold tracking-tight md:text-3xl"
      >
        {title}
      </h2>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">{lead}</p>
      <div className="mt-10">{children}</div>
    </section>
  );
}
