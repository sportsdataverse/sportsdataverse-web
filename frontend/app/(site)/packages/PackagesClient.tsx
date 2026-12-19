"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PipelineLink } from "@lib/ecosystemStatus";
import type { PublicPackage } from "@lib/packageVisibility";

// A lazy card can suspend during hydration and replace the visible filters
// with the route fallback between pointerdown and click.
import PackageCard from "@components/PackageCard";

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
  const controls = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("");

  // Native controls can change before the client bundle arrives. Read their
  // current values on hydration as well as on subsequent input changes.
  function readFilters() {
    const root = controls.current;
    if (!root) return;
    setQuery(root.querySelector<HTMLInputElement>('input[name="package-search"]')?.value ?? "");
    setLanguage(root.querySelector<HTMLInputElement>('input[name="language"]:checked')?.value ?? "");
  }
  useEffect(readFilters, []);

  return (
    <>
      <div ref={controls} onChange={readFilters} className="mt-8 flex flex-wrap items-center gap-4">
        <div className="relative w-full max-w-sm">{search}</div>
        <div role="radiogroup" aria-label="Filter packages by language" className="flex flex-wrap gap-2">
          {["", ...sections.map((section) => section.title)].map((value) => (
            <label key={value} className="cursor-pointer">
              <input
                className="peer sr-only"
                type="radio"
                name="language"
                value={value}
                defaultChecked={value === ""}
              />
              <span className="inline-flex min-h-8 items-center rounded-full border border-border px-3 font-headline text-sm font-bold uppercase tracking-wide text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background">
                {value || "All"}
              </span>
            </label>
          ))}
        </div>
        {banner}
      </div>

      {sections
        .filter((section) => language === "" || section.title === language)
        .map((section) => <Section key={section.title} section={section} query={query} />)}
    </>
  );
}
