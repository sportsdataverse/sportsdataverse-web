"use client";

import Link from "next/link";
import { useState } from "react";
import { archive, license, searchCatalog } from "@lib/publicData";
import ResultTable from "./ResultTable";
import { control, panel, textLink } from "./PublicDataPage";

export default function DatasetCatalog() {
  const [term, setTerm] = useState("");
  const [league, setLeague] = useState("");
  const [selected, select] = useState("");
  const [year, setYear] = useState("");
  const results = searchCatalog(term, league);
  const dataset = results.find(d => d.slug === selected) ?? results[0];
  const release = dataset?.releases.find(r => String(r.year) === year)
    ?? dataset?.releases.find(r => term.includes(String(r.year))) ?? dataset?.releases[0];
  return <>
    <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
      <label className="grid gap-1.5 text-sm font-medium">Find a dataset
        <input type="search" value={term} className={control} placeholder="Try rebounds, full_name or 2025"
          onChange={e => {setTerm(e.target.value); setYear("");}} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">League
        <select className={control} value={league} onChange={e => setLeague(e.target.value)}>
          <option value="">All leagues</option><option>NBA</option><option value="MBB">Men’s college basketball</option>
        </select>
      </label>
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground" role="status">{results.length} matching {results.length === 1 ? "dataset" : "datasets"}</p>
        {results.map(d => <button key={d.slug} type="button" aria-pressed={d === dataset}
          className="block w-full rounded-lg border bg-card p-3 text-left hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/5"
          onClick={() => { select(d.slug); setYear(""); }}>
          <span className="text-xs font-semibold text-primary">{d.league} · Free</span>
          <strong className="block">{d.title}</strong>
          <span className="text-sm text-muted-foreground">{d.releases.map(r => r.year).join(" · ")}</span>
        </button>)}
      </div>
      {!dataset ? <p>Try another field or clear the league filter.</p> :
        <article key={dataset.slug} className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{dataset.league} · {dataset.title}</h2>
              <p className="text-sm text-muted-foreground">{dataset.grain}</p>
            </div>
            <label className="flex items-center gap-3 text-sm">Season
              <select className={control} value={release.year} onChange={e => setYear(e.target.value)}>
                {dataset.releases.map(r => <option key={r.year}>{r.year}</option>)}
              </select>
            </label>
          </div>
          <p className="break-words text-sm">Key fields · <code>{dataset.keys.join(", ")}</code></p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Sample · Free</h3>
            <a className={textLink} href={release.url}>Download {release.year} CSV</a>
          </div>
          <ResultTable key={release.year} rows={release.sample} />
          <div className="flex flex-wrap gap-4 text-sm">
            <Link className={textLink} href={"/data/releases#" + dataset.slug}>Other seasons and open packages</Link>
            <Link className={textLink} href={"/data/availability?dataset=" + dataset.slug}>Field coverage by season</Link>
            <Link className={textLink} href={"/data/quality#" + dataset.slug}>Release quality and corrections</Link>
          </div>
          <details className="border-y py-3">
            <summary className="cursor-pointer font-semibold">Field definitions ({dataset.fields.length})</summary>
            <p className="my-3 text-sm">This guide covers the sample columns. The archive file includes additional fields.</p>
            <ResultTable rows={dataset.definitions} />
            <Link className={textLink} href="/data/tutorial">Try a historical API query</Link>
          </details>
          <p className="text-sm text-muted-foreground">Selected rows from ESPN via{" "}
            <a className={textLink} href={archive + "/releases/tag/" + dataset.tag}>SportsDataverse</a>
            {" "}· <a className={textLink} href={license}>CC BY 4.0</a>
          </p>
        </article>}
    </div>
  </>;
}
