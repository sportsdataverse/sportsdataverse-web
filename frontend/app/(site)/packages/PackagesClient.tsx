"use client";

import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import type { DirectorySection, DirectoryStatus } from "@lib/packageCards";
import { defaults, languages, directoryFilters, packageIndex, packageLink, packageMatch, resources, type DirectoryFilters } from "@lib/packageFilters";
import PackageCard from "@components/PackageCard";

const field = "block w-full min-w-0 min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base";
const action = "inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4";

type DirectoryData = {
  listing: Promise<{ sections: DirectorySection[]; examples: boolean; empty: boolean }>;
  status: DirectoryStatus;
};

export default function PackagesClient({ listing, status, initial }: DirectoryData & {
  initial: DirectoryFilters;
}) {
  const controls = useRef<HTMLFormElement>(null);
  const [filters, setFilters] = useState(initial);
  // The streamed controls can receive a tap before React attaches. Read
  // their native values on hydration and after browser history restoration.
  function readFilters() {
    if (!controls.current) return;
    const data = new FormData(controls.current);
    const value = (key: string) => String(data.get(key) ?? "");
    setFilters(directoryFilters({ q: value("package-search"), language: value("language"), has: value("has") }));
  }
  useEffect(() => {
    readFilters();
    window.addEventListener("pageshow", readFilters);
    return () => window.removeEventListener("pageshow", readFilters);
  }, []);

  function reset() {
    const form = controls.current;
    if (!form) return;
    const search = form.querySelector<HTMLInputElement>('input[name="package-search"]')!;
    search.value = "";
    form.querySelector<HTMLInputElement>('input[name="language"][value=""]')!.checked = true;
    form.querySelector<HTMLSelectElement>("select")!.value = "all";
    setFilters(defaults);
    search.focus();
  }
  return <>
    <form action="/packages#directory" role="search" aria-label="Package directory" ref={controls} onChange={readFilters}
      className="grid min-w-0 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto]">
      <label className="min-w-0 text-sm font-medium">Search packages
        <input className={field + " mt-1"} name="package-search" maxLength={120} defaultValue={initial.q}
          placeholder="Name, sport or description" aria-controls="matches"
          onKeyDown={e => { if (e.key === "Escape" && !e.nativeEvent.isComposing) {
            e.preventDefault(); e.currentTarget.value = ""; readFilters();
          }}}/>
      </label>
      <label className="min-w-0 text-sm font-medium">Available resources
        <select className={field + " mt-1"} name="has" defaultValue={initial.has} aria-controls="matches">
          {Object.entries(resources).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <div role="radiogroup" aria-label="Filter packages by language" className="flex flex-wrap gap-2 max-lg:sm:col-span-2">
        {["", ...languages].map(value => <label key={value} className="cursor-pointer">
          <input className="peer sr-only" type="radio" name="language" value={value} defaultChecked={initial.language === value}/>
          <span className="inline-flex min-h-11 items-center rounded-full border border-border px-3 font-headline text-sm font-bold uppercase tracking-wide text-muted-foreground hover:text-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background">
            {value || "All"}
          </span>
        </label>)}
      </div>
      <noscript><button type="submit" className={action}>Filter packages</button></noscript>
    </form>
    <Suspense fallback={<p className="mt-2 text-muted-foreground" id="matches" role="status">Loading packages…</p>}>
      <Results listing={listing} status={status} filters={filters} reset={reset}/>
    </Suspense>
  </>;
}

function Results({ listing, status, filters, reset }: DirectoryData & { filters: DirectoryFilters; reset: () => void }) {
  const { sections, examples, empty } = use(listing);
  const catalog = useMemo(() => sections.map(section => {
    const index = packageIndex(section.items);
    const entries = section.items.map((pkg, i) => ({
      pkg, search: index[i], card: <PackageCard key={pkg._id} pkg={pkg} status={status}/>,
    }));
    return { ...section, entries };
  }), [sections, status]);

  const matches = packageMatch(filters);
  const visible = catalog.filter(s => !filters.language || s.title === filters.language).map(s => ({
    ...s, results: s.entries.filter(e => matches(e.pkg, e.search)),
  }));
  const count = visible.reduce((n,s) => n + s.results.length, 0);
  const total = catalog.reduce((n,s) => n + s.entries.length, 0);
  const active = packageLink(filters) !== packageLink(defaults);
  const unit = examples ? "example" : "package";

  return <>
    {examples && <p className="mt-3 border-l-2 border-primary pl-3 text-sm" role="status">
      The package directory is temporarily unavailable. Showing three installation examples from the public guide.
      {" "}<a className="underline" href={packageLink(filters).split("#")[0]}>Try again</a>
    </p>}
    {empty && <p className="mt-3" role="status">No public packages are listed yet.</p>}
    <div className="mt-2 flex flex-wrap items-center gap-x-5 text-sm">
      <p role="status" aria-atomic="true" className="font-medium tabular-nums">{count} of {total} {unit}{total === 1 ? "" : "s"}</p>
      <a href="#matches" className={action}>Skip to results</a>
      <a href={packageLink(filters)} className={action}>Link to results</a>
      {active && <button type="button" onClick={reset} className={action}>Reset filters</button>}
    </div>
    <div id="matches" tabIndex={-1} className="space-y-8 pt-4 scroll-mt-24">
      {visible.map(({ title, note, results, entries }) => <section key={title}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border pb-2">
          <h2 className="font-headline text-3xl font-bold uppercase tracking-wide">{title}</h2>
          <p className="font-mono text-xs text-muted-foreground">{results.length} of {entries.length} · {note}</p>
        </div>
        {!results.length ? <p className="py-4 text-sm text-muted-foreground wrap-anywhere">
          {!entries.length ? "No " + title + " " + unit + "s listed yet." :
            "No " + title + " " + unit + "s match" + (filters.q ? " “" + filters.q + "”" : " these filters") + "."}
        </p> : <div className="mt-3 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.map(({ pkg, card }) => <div key={pkg._id} className={pkg.flagship ? "col-span-full" : "min-w-0"}>{card}</div>)}
        </div>}
      </section>)}
    </div>
  </>;
}
