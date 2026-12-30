"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import type { PublicRelease } from "@lib/publicQuality";
import { releaseLinks } from "@lib/qualityView";
import { releaseId, releaseManifest, releasePlan, toggleFiles } from "@lib/releasePlan";
import { control, textLink } from "./PublicDataPage";

const action = buttonVariants({ variant: "outline", className: "min-h-11" });
const secondary = buttonVariants({ variant: "ghost", className: "min-h-11" });

function PlanActions({ plan, license }: { plan: ReturnType<typeof releasePlan>; license: string }) {
  const [message, report] = useState("");
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const disabled = !plan.selected.length || busy;

  async function copy(value: string) {
    setBusy(true);
    setManual("");
    try {
      await navigator.clipboard.writeText(value);
      report(value === plan.link ? "Plan link copied." : "CSV URLs copied.");
    } catch {
      report("Select and copy the text below.");
      setManual(value);
    } finally {
      setBusy(false);
    }
  }

  async function download(button: HTMLButtonElement, format: "csv" | "json") {
    setBusy(true);
    setManual("");
    try {
      const manifest = releaseManifest(plan, license);
      const json = format === "json";
      const text = json ? JSON.stringify(manifest, null, 2) : (await import("@lib/workspaceQuery")).csv(manifest.files);
      // A selection change remounts these controls. Never export a stale inventory.
      if (!button.isConnected) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], {
        type: json ? "application/json" : "text/csv;charset=utf-8",
      }));
      link.download = "sdv-releases." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      report("Download started.");
    } catch {
      report("Could not prepare the download. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="flex flex-wrap gap-2">
      <button className={action} disabled={disabled} onClick={() => copy(plan.link)}>Copy plan link</button>
      <button className={action} disabled={disabled} onClick={() => copy(plan.urls)}>Copy CSV URLs</button>
      <button className={action} disabled={disabled} onClick={e => download(e.currentTarget, "json")}>Download JSON</button>
      <button className={action} disabled={disabled} onClick={e => download(e.currentTarget, "csv")}>Download inventory</button>
    </div>
    <p role="status" className="text-sm">{message}</p>
    {manual && <textarea readOnly aria-label="Text to copy" value={manual} rows={3}
      className={control} onFocus={e => e.currentTarget.select()} />}
  </>;
}

type Props = { releases: PublicRelease[]; initial: string[] | null; license: string };

export default function ReleasePlan({ releases, initial, license }: Props) {
  const [selection, setSelection] = useState(initial);
  const ids = selection ?? [];
  const plan = releasePlan(releases, ids);
  const count = plan.selected.length;

  function select(next: string[]) {
    setSelection(next);
    window.history.replaceState(null, "", releasePlan(releases, next).path + window.location.hash);
  }

  return <>
    <div className="scroll-mt-24 space-y-2 rounded-lg bg-muted p-3" id="download-plan">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="font-headline text-lg font-bold uppercase">Download plan</h3>
        <button className={secondary} disabled={!count && selection !== null}
          onClick={() => select([])}>Clear selection</button>
      </div>
      <p className="text-sm">Choose seasons below, then save a JSON manifest or CSV inventory with source URLs and checksums.
        Download each dataset using its CSV link.</p>
      <noscript>Enable JavaScript for plan controls. Individual CSV links work without it.</noscript>
      {selection === null && <p role="alert">This plan contains unavailable or repeated files. Choose the seasons again.</p>}
      <p role="status" className="font-semibold tabular-nums">
        {count} {count === 1 ? "file" : "files"} · {plan.rows.toLocaleString("en-US")} rows
      </p>
      <PlanActions key={plan.path} plan={plan} license={license} />
    </div>
    {[...new Set(releases.map(r => r.slug))].map(slug => {
      const group = releases.filter(r => r.slug === slug);
      const name = group[0].name;
      const keys = group.map(releaseId);
      return <fieldset id={slug} key={slug} className="min-w-0 scroll-mt-24">
        <legend className="sr-only">{name}</legend>
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h3 className="font-semibold">{name}</h3>
          {group.length > 1 && <button className={secondary} onClick={() => select(toggleFiles(ids, keys))}>
            {keys.every(id => ids.includes(id)) ? "Deselect all" : "Select all"}
          </button>}
        </div>
        {group.map(r => {
          const id = releaseId(r);
          const links = releaseLinks(r);
          return <div key={id} className="flex flex-wrap items-center gap-x-4 border-t py-1 text-sm">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" className="size-5 accent-primary" checked={ids.includes(id)}
                onChange={() => select(toggleFiles(ids, [id]))} />
              <span className="sr-only">{name} </span>{r.year}
            </label>
            <span className="tabular-nums">{r.rows.toLocaleString("en-US")} rows</span>
            <span className="text-muted-foreground">Published <time dateTime={r.updated}>{r.updated.slice(0, 10)}</time></span>
            <div className="flex flex-wrap gap-x-4 sm:ml-auto">
              <a className={textLink + " py-3"} title={r.file} href={r.url}>{r.year} CSV<span className="sr-only"> · {name}</span></a>
              <Link className={textLink + " py-3"} prefetch={false} href={links.catalog}>Catalog<span className="sr-only"> · {name} {r.year}</span></Link>
              <Link className={textLink + " py-3"} prefetch={false} href={links.path}>Verify<span className="sr-only"> · {name} {r.year}</span></Link>
            </div>
          </div>;
        })}
      </fieldset>;
    })}
    <a className={textLink + " inline-block py-3 text-sm"} href="#download-plan">Back to download plan</a>
  </>;
}
