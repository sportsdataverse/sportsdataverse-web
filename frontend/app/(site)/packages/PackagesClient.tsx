"use client";

import { lazy, useMemo, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import type { PipelineLink } from "@lib/ecosystemStatus";
import type { PublicPackage } from "@lib/packageVisibility";

// The route's Suspense boundary streams the header first. Keep the images
// and status icons in the directory chunk while still rendering cards on the server.
const PackageCard = lazy(() => import("@components/PackageCard"));

export interface DirectorySection {
  title: string;
  note: string;
  items: {
    search: string;
    flagship: boolean;
    pkg: PublicPackage;
    pipelines?: PipelineLink[];
  }[];
}

function Section({ section, query }: { section: DirectorySection; query: string }) {
  const { title, note, items } = section;
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  // Keep the same element for each matching card as the visitor types.
  const cards = useMemo(() => items.map(({ pkg, pipelines, search, flagship }) => ({
    search,
    flagship,
    card: <PackageCard key={pkg._id} pkg={pkg} pipelines={pipelines} />,
  })), [items]);
  const shown = cards.filter((item) => terms.every((term) => item.search.includes(term)));
  const total = shown.length;
  const flagship = shown.filter((item) => item.flagship);
  const rest = shown.filter((item) => !item.flagship);
  return (
    <section className="mt-12">
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
        <h2 className="font-headline text-3xl font-bold uppercase tracking-wide">
          {title}
        </h2>
        <p className="font-mono text-xs text-muted-foreground">
          {total} package{total === 1 ? "" : "s"} · {note}
        </p>
      </div>
      {total === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">
          {query
            ? `No ${title} packages match “${query}”.`
            : `No ${title} packages listed yet.`}
        </p>
      ) : (
        <>
          {flagship.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-2">{flagship.map((item) => item.card)}</div>
          )}
          {rest.length > 0 && (
            <div className="mt-2 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((item) => item.card)}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Keep filtering local. The server supplies ordered sections and search text. */
export default function PackagesClient({
  sections,
  search,
  banner,
}: {
  sections: DirectorySection[];
  search: ReactNode;
  banner: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<string | null>(null);

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {/* The input is server-rendered. Listen here for its bubbling change event. */}
        <div
          className="relative w-full max-w-sm"
          onChange={(event) => {
            if (event.target instanceof HTMLInputElement) setQuery(event.target.value);
          }}
        >
          {search}
        </div>
        <div role="group" aria-label="Filter packages by language" className="flex flex-wrap gap-2">
          {[null, ...sections.map((section) => section.title)].map((l) => (
            <button
              key={l ?? "all"}
              type="button"
              aria-pressed={language === l}
              onClick={() => setLanguage(l)}
              className={clsx(
                "inline-flex min-h-8 items-center rounded-full border px-3 font-headline text-sm font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                language === l
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
              )}
            >
              {l ?? "All"}
            </button>
          ))}
        </div>
        {banner}
      </div>

      {sections
        .filter((section) => language === null || section.title === language)
        .map((section) => <Section key={section.title} section={section} query={query} />)}
    </>
  );
}
