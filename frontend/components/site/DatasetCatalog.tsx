"use client";

import { useEffect, useState } from "react";
import { Button } from "@components/ui/button";
import { catalogView, changeSeason, emptyFilters, fields, matchingFields, seasons, type Selection } from "@lib/catalogView";
import CatalogRelease from "./CatalogRelease";
import { control, panel } from "./PublicDataPage";

const input = control + " min-h-11 min-w-0";
const label = "grid min-w-0 gap-1.5 text-sm font-medium";

export default function DatasetCatalog({ initial }: { initial: Selection }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [selected, select] = useState(initial);
  const { term, league, season, field } = filters;
  const { results, dataset, release } = catalogView(filters, selected);

  // Keep a shared link in sync while browsing without leaking search terms to the URL.
  const slug = dataset?.slug, year = release?.year;
  useEffect(() => {
    if (!initial.slug) return;
    const url = new URL(window.location.href);
    if (slug && year) {
      url.searchParams.set("dataset", slug);
      url.searchParams.set("season", String(year));
    } else {
      url.searchParams.delete("dataset");
      url.searchParams.delete("season");
    }
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [initial.slug, slug, year]);

  function filter(patch: Partial<typeof emptyFilters>) {
    setFilters(patch.season === undefined ? { ...filters, ...patch } : changeSeason(filters, patch.season, "filter"));
    // Keep the release from a shared link when narrowing the list by field or league.
    if (patch.season !== undefined || patch.term?.split(/\s+/).some(token => /^\d{4}$/.test(token))) {
      select({ slug: selected.slug, year: "" });
    }
  }

  return <>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className={label}>Find a dataset
        <input type="search" value={term} className={input} placeholder="Try rebounds or full_name"
          onChange={e => filter({ term: e.target.value })} />
      </label>
      <label className={label}>League
        <select className={input} value={league} onChange={e => filter({ league: e.target.value })}>
          <option value="">All leagues</option><option>NBA</option><option value="MBB">Men’s college basketball</option>
        </select>
      </label>
      <label className={label}>Release season
        <select className={input} value={season} onChange={e => filter({ season: e.target.value })}>
          <option value="">All seasons</option>
          {seasons.map(y => <option key={y}>{y}</option>)}
        </select>
      </label>
      <label className={label}>Sample field
        <select className={input} value={field} onChange={e => filter({ field: e.target.value })}>
          <option value="">All sample fields</option>
          {fields.map(f => <option key={f}>{f}</option>)}
        </select>
      </label>
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-sm text-muted-foreground" role="status">{results.length} matching {results.length === 1 ? "dataset" : "datasets"}</p>
          <Button variant="ghost" className="min-h-11 px-2" onClick={() => {
            setFilters(emptyFilters);
            select({ slug: "", year: "" });
          }}>Clear filters</Button>
        </div>
        {results.map(d => {
          const matches = matchingFields(d, term);
          return <button key={d.slug} type="button" aria-pressed={d === dataset}
            className="block w-full cursor-pointer rounded-lg border bg-card p-3 text-left hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/5"
            onClick={() => select({ slug: d.slug, year: d === dataset ? String(year) : "" })}>
            <span className="text-xs font-semibold text-primary">{d.league} · Free</span>
            <strong className="block">{d.title}</strong>
            <span className="text-sm text-muted-foreground">{d.releases.map(r => r.year).join(" · ")}</span>
            {matches.length > 0 && <span className="block break-words text-sm">Matching fields · {matches.join(", ")}</span>}
          </button>;
        })}
      </div>
      {!dataset || !release ? <p>No matching releases. Change a filter or choose Clear filters to start again.</p> :
        <article key={dataset.slug} className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{dataset.league} · {dataset.title}</h2>
              <p className="text-sm text-muted-foreground">{dataset.grain}</p>
            </div>
            <label className="flex items-center gap-3 text-sm">Season
              <select className={input} value={release.year} onChange={e => {
                select({ slug: dataset.slug, year: e.target.value });
                setFilters(changeSeason(filters, e.target.value, "panel"));
              }}>
                {dataset.releases.map(r => <option key={r.year}>{r.year}</option>)}
              </select>
            </label>
          </div>
          <CatalogRelease key={release.year} dataset={dataset} release={release} />
        </article>}
    </div>
  </>;
}
