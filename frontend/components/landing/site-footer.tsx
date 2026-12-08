export const REPOSITORY_URL = "https://github.com/CraftedByMehathab/care-atlas";

export function SiteFooter() {
  return (
    <footer className="mt-8 bg-muted">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground">
        <p>
          <span className="font-semibold text-foreground">CareAtlas</span> ·
          Licensed under Apache 2.0
        </p>
        <a
          href={REPOSITORY_URL}
          className="text-citation underline-offset-4 hover:underline"
        >
          Source on GitHub
        </a>
      </div>
    </footer>
  );
}
