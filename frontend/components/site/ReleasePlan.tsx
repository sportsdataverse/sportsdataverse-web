"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { releaseLinks } from "@lib/qualityView";
import { type PlanFile, releaseId, releaseManifest, releasePlan, toggleFiles } from "@lib/releasePlan";
import { control, textLink } from "./PublicDataPage";

const RestorePlan = dynamic(() => import("./RestorePlan"), {
  loading: () => <p role="status">Loading plan reader…</p>,
});

const action = buttonVariants({ variant: "outline", className: "min-h-11" });
const secondary = buttonVariants({ variant: "ghost", size: "sm", className: "min-h-11 max-sm:px-2" });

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

type Props = { releases: PlanFile[]; initial: string[] | null; edition?: string; license: string };

export default function ReleasePlan({ releases, initial, edition, license }: Props) {
  const [selection, setSelection] = useState(initial);
  const [previous, setPrevious] = useState<string[] | null>(null);
  const [restore, setRestore] = useState(false);
  const ids = selection ?? [];
  const plan = releasePlan(releases, ids, edition);
  const count = plan.selected.length;

  function select(next: string[], undo = false) {
    setPrevious(undo ? null : ids);
    setSelection(next);
    window.history.replaceState(null, "", releasePlan(releases, next, edition).path + window.location.hash);
  }

  return <>
    {ids.length > 0 && <input type="hidden" name="files" form="edition-form" value={ids.join(",")} />}
    <div className="scroll-mt-24 space-y-2 rounded-lg bg-muted p-3" id="download-plan">
      <div className="flex flex-wrap items-center">
        <h3 className="mr-auto font-headline text-lg font-bold uppercase max-sm:w-full">Download plan</h3>
        <button className={secondary} disabled={count === releases.length}
          onClick={() => select(releases.map(releaseId))}>Select archive</button>
        <button className={secondary} disabled={!count && selection !== null}
          onClick={() => select([])}>Clear selection</button>
      </div>
      <p className="text-sm">Select all {releases.length} files or choose seasons below. Export URLs and checksums as JSON or CSV.
        Use each file’s CSV link to download its data.</p>
      <noscript>Enable JavaScript for plan controls. Individual CSV links work without it.</noscript>
      {selection === null && <p role="alert">This plan contains unavailable or repeated files. Choose the seasons again.</p>}
      <p role="status" className="font-semibold tabular-nums">
        {count} {count === 1 ? "file" : "files"} · {plan.rows.toLocaleString("en-US")} rows
        <span className="block text-sm font-normal">
          {plan.datasets} {plan.datasets === 1 ? "dataset" : "datasets"} · {plan.seasons} {plan.seasons === 1 ? "season" : "seasons"}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-1 text-sm max-sm:grid max-sm:grid-cols-2">
        <span>By season</span>
        {[...new Set(releases.map(r => r.year))].sort((a, b) => b - a).map(year => {
          const keys = releases.filter(r => r.year === year).map(releaseId);
          const all = keys.every(id => ids.includes(id));
          return <button key={year} className={secondary} onClick={() => select(toggleFiles(ids, keys))}>
            {all ? "Remove" : "Add"} {year}
          </button>;
        })}
        {previous && <button className={secondary} onClick={() => select(previous, true)}>Undo change</button>}
      </div>
      <PlanActions key={plan.path} plan={plan} license={license} />
      <button className={secondary} aria-expanded={restore} onClick={() => setRestore(open => !open)}>
        Restore a saved plan
      </button>
      {restore && <RestorePlan key={plan.path} releases={releases} ids={ids} select={select} />}
    </div>
    {[...new Set(releases.map(r => r.slug))].map(slug => {
      const group = releases.filter(r => r.slug === slug);
      const name = group[0].name;
      const keys = group.map(releaseId);
      return <fieldset id={slug} key={slug} aria-labelledby={slug + "-title"} className="min-w-0 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h3 id={slug + "-title"} className="font-headline text-lg font-bold">{name}</h3>
          {group.length > 1 && <button className={secondary} onClick={() => select(toggleFiles(ids, keys))}>
            {keys.every(id => ids.includes(id)) ? "Deselect all" : "Select all"}
          </button>}
        </div>
        {group.map(r => {
          const id = releaseId(r);
          const links = releaseLinks(r);
          const description = name + " " + r.year;
          return <div key={id} className="flex flex-wrap items-center gap-x-4 border-t py-1 text-sm">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" aria-label={description} className="size-5 accent-primary" checked={ids.includes(id)}
                onChange={() => select(toggleFiles(ids, [id]))} />
              {r.year}
            </label>
            <span className="tabular-nums">{r.rows.toLocaleString("en-US")} rows</span>
            <time className="text-muted-foreground max-sm:w-full" dateTime={r.updated}>Published {r.updated.slice(0, 10)}</time>
            <a className={textLink + " py-3 sm:ml-auto"} title={r.file} href={r.url}
              aria-label={r.year + " CSV · " + name}>{r.year} CSV</a>
            <Link className={textLink + " py-3"} prefetch={false} href={links.catalog}
              aria-label={"Catalog · " + description}>Catalog</Link>
            <Link className={textLink + " py-3"} prefetch={false} href={links.path}
              aria-label={"Verify · " + description}>Verify</Link>
          </div>;
        })}
      </fieldset>;
    })}
    <a className={textLink + " inline-block py-3 text-sm"} href="#download-plan">Back to download plan</a>
  </>;
}
