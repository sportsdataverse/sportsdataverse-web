"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { archive, license } from "@lib/publicData";
import { releaseText, rowChange, type Dataset, type Release } from "@lib/catalogView";
import CatalogPreview from "./CatalogPreview";
import { control, textLink } from "./PublicDataPage";

const action = buttonVariants({ variant: "outline", className: "min-h-11" });

function CompareRelease({ dataset, release }: { dataset: Dataset; release: Release }) {
  const [year, setYear] = useState("");
  const others = dataset.releases.filter(r => r.year !== release.year);
  if (!others.length) return <p className="text-sm">No other season is available for comparison.</p>;
  const baseline = others.find(r => String(r.year) === year);
  const change = baseline && rowChange(release.rowCount, baseline.rowCount);
  return <div className="space-y-2 text-sm">
    <label className="flex items-center gap-3">Compare with
      <select className={control + " min-h-11 w-auto"} value={year} onChange={e => setYear(e.target.value)}>
        <option value="">Choose season</option>
        {others.map(r => <option key={r.year}>{r.year}</option>)}
      </select>
    </label>
    <div role="status">
      {baseline && change && <>
        <p className="font-medium tabular-nums">{release.year} vs {baseline.year} ({baseline.rowCount.toLocaleString("en-US")} rows) ·{" "}
          {change.difference.toLocaleString("en-US", { signDisplay: "exceptZero" })} rows{" "}
          ({change.percent == null ? "percentage unavailable" :
            change.percent.toLocaleString("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 }) + "%"})</p>
        <p className="text-muted-foreground">Counts cover both full CSVs. Differences can reflect coverage or repeated entries.</p>
      </>}
    </div>
  </div>;
}

// The parent keys this panel by release, so pending clipboard feedback cannot follow a season switch.
export default function CatalogRelease({ dataset, release }: { dataset: Dataset; release: Release }) {
  const { link, coveragePath, citation } = releaseText(dataset, release);
  const [message, setMessage] = useState("");
  const [fallback, setFallback] = useState("");
  const [busy, setBusy] = useState(false);
  const [definitions, setDefinitions] = useState(false);

  async function copy(label: string, value: string) {
    setBusy(true);
    setMessage("");
    setFallback("");
    try {
      await navigator.clipboard.writeText(value);
      setMessage(label + " copied.");
    } catch {
      setFallback(value);
      setMessage("Clipboard unavailable. Select and copy the text below.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="flex flex-wrap items-center gap-x-5">
      <a className={textLink + " py-3"} href={release.url}>Download {release.year} CSV</a>
      <a className={textLink + " py-3"} href="#catalog-sample">View sample</a>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="font-semibold">Sample · {release.sample.length} of {release.rowCount.toLocaleString("en-US")} rows</h3>
        <p className="text-sm text-muted-foreground">CSV published <time dateTime={release.updated}>{release.updated.slice(0, 10)} UTC</time></p>
      </div>
      <CompareRelease dataset={dataset} release={release} />
    </div>
    <div id="catalog-sample" className="scroll-mt-24" tabIndex={-1}>
      <CatalogPreview label="Sample rows" rows={release.sample} />
    </div>
    <p className="break-words text-sm">Key fields · <code>{dataset.keys.join(", ")}</code></p>
    <div className="space-y-2 text-sm">
      <p className="text-muted-foreground">Selected rows from ESPN via{" "}
        <a className={textLink} href={archive + "/releases/tag/" + dataset.tag}>SportsDataverse</a>
        {" "}· <a className={textLink} href={license}>CC BY 4.0</a>
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={action} disabled={busy} onClick={() => copy("Link", link)}>Copy link</button>
        <button type="button" className={action} disabled={busy} onClick={() => copy("Citation", citation)}>Copy citation</button>
      </div>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Release details</summary>
        <p className="break-all">{release.file} · {release.updated}</p>
        <p className="my-2">SHA-256 · <code className="break-all">{release.sha256}</code></p>
        <button type="button" className={action} disabled={busy} onClick={() => copy("SHA-256", release.sha256)}>Copy SHA-256</button>
      </details>
      <p role="status">{message}</p>
      {fallback && <textarea className={control} aria-label="Text to copy" rows={4} readOnly value={fallback}
        onFocus={e => e.currentTarget.select()} />}
    </div>
    <div className="flex flex-wrap gap-4 text-sm">
      <Link className={textLink} prefetch={false} href={"/data/releases#" + dataset.slug}>Other seasons and open packages</Link>
      <Link className={textLink} prefetch={false} href={coveragePath}>Field coverage by season</Link>
      <Link className={textLink} prefetch={false} href={"/data/quality?dataset=" + dataset.slug + "&season=" + release.year}>Release quality and corrections</Link>
    </div>
    <details className="border-y py-3" onToggle={e => setDefinitions(e.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold">Field definitions ({dataset.fields.length})</summary>
      <p className="my-3 text-sm">This guide covers the sample columns. The archive file includes additional fields.</p>
      {definitions && <CatalogPreview label="Sample fields" rows={dataset.definitions} />}
      <Link className={textLink} prefetch={false} href="/data/tutorial">Try a historical API query</Link>
    </details>
  </>;
}
