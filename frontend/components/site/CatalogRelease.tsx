"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@components/ui/button";
import { archive, license } from "@lib/publicData";
import { releaseText, rowChange, type Dataset, type Release } from "@lib/catalogView";
import ResultTable from "./ResultTable";
import { control, textLink } from "./PublicDataPage";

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
  const { link, citation } = releaseText(dataset, release);
  const [message, setMessage] = useState("");
  const [fallback, setFallback] = useState("");
  const [busy, setBusy] = useState(false);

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
    <p className="break-words text-sm">Key fields · <code>{dataset.keys.join(", ")}</code></p>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="font-semibold">Sample · {release.sample.length} of {release.rowCount.toLocaleString("en-US")} rows</h3>
        <p className="text-sm text-muted-foreground">CSV published <time dateTime={release.updated}>{release.updated.slice(0, 10)} UTC</time></p>
      </div>
      <a className={textLink + " py-3"} href={release.url}>Download {release.year} CSV</a>
    </div>
    <CompareRelease dataset={dataset} release={release} />
    <ResultTable rows={release.sample} />
    <div className="space-y-2 text-sm">
      <p className="text-muted-foreground">Selected rows from ESPN via{" "}
        <a className={textLink} href={archive + "/releases/tag/" + dataset.tag}>SportsDataverse</a>
        {" "}· <a className={textLink} href={license}>CC BY 4.0</a>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => copy("Link", link)}>Copy link</Button>
        <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => copy("Citation", citation)}>Copy citation</Button>
      </div>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Release details</summary>
        <p className="break-all">{release.file} · {release.updated}</p>
        <p className="my-2">SHA-256 · <code className="break-all">{release.sha256}</code></p>
        <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => copy("SHA-256", release.sha256)}>Copy SHA-256</Button>
      </details>
      <p role="status">{message}</p>
      {fallback && <textarea className={control} aria-label="Text to copy" rows={4} readOnly value={fallback}
        onFocus={e => e.currentTarget.select()} />}
    </div>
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
  </>;
}
