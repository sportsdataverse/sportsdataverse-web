"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";
import type { PublicRelease } from "@lib/publicQuality";
import type { Check } from "@lib/qualityCheck";
import { checksumLine, fileLimitMiB, releaseLinks, sidecarLimitKiB, type CheckMethod } from "@lib/qualityView";

const input = control + " min-h-11 min-w-0 max-sm:text-base";
const outline = buttonVariants({ variant: "outline", className: "min-h-11" });
const action = buttonVariants({ className: "min-h-11" });
type Selection = { releases: PublicRelease[]; target: PublicRelease };
type Completed = { Result: typeof import("./ReleaseResult").Result; check: Check };
const methods = { file: "Choose file", paste: "Paste checksum", sidecar: "Checksum file" };

function Compare({ releases, target, method }: Selection & { method: CheckMethod }) {
  const file = useRef<HTMLInputElement>(null);
  const pasted = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");
  const [result, setResult] = useState<Completed | null>(null);
  const sidecar = method === "sidecar";
  useEffect(() => () => pending.current?.abort(), []);

  function clear() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setResult(null);
    report("");
  }

  function reset() {
    clear();
    const field = method === "paste" ? pasted.current : file.current;
    if (field) {
      field.value = "";
      field.focus();
    }
  }

  async function verify() {
    clear();
    const source = method === "paste" ? pasted.current?.value : file.current?.files?.[0];
    if (source === undefined) return report(sidecar ? "Choose a checksum file first." : "Choose a CSV file first.");
    const controller = new AbortController();
    const { signal } = controller;
    pending.current = controller;
    setBusy(true);
    let loaded = false;
    try {
      const { verifyInput, Result } = await import("./ReleaseResult");
      if (signal.aborted) return;
      loaded = true;
      const check = await verifyInput(releases, target, method, source, signal);
      if (signal.aborted) return;
      if (typeof check === "string") report(check);
      else setResult({ Result, check });
    } catch {
      if (!signal.aborted) report(loaded ? "Could not read the file. Choose it again or paste a checksum."
        : "Could not load verification. Try checking again or reload this page.");
    } finally {
      if (!signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="space-y-3">
    {method !== "paste" ? <label className="grid min-w-0 gap-1 text-sm">{sidecar ? "Local .sha256 file" : "Local CSV"}
      <input ref={file} type="file" accept={sidecar ? ".sha256,text/plain" : ".csv,text/csv"}
        className={input + " file:mr-3 file:text-primary"} onChange={clear} />
    </label> : <label className="grid min-w-0 gap-1 text-sm">SHA-256 checksum
      <textarea ref={pasted} autoComplete="off" spellCheck={false} rows={3} placeholder="64 characters or a sha256sum line"
        className={input + " font-mono"} onChange={clear} />
    </label>}
    <div className="flex flex-wrap gap-2">
      {busy ? <button type="button" className={outline} onClick={clear}>Cancel check</button> :
        <button type="button" className={action} onClick={verify}>
          {sidecar ? "Check checksum file" : method === "file" ? "Check file" : "Check checksum"}
        </button>}
      <button type="button" className={outline} onClick={reset}>Clear check</button>
    </div>
    <p role="status" className="text-sm font-semibold">{result
      ? <>{method === "file" ? "File" : "Checksum"} {result.check.receipt.result === "match" ? "matches" : "does not match"} the selected release.</>
      : busy ? "Checking…" : message}</p>
    {result && <result.Result result={result.check} />}
  </div>;
}

function VerifyRelease({ releases, target }: Selection) {
  const links = releaseLinks(target);
  const [method, setMethod] = useState<CheckMethod>("file");
  const [copy, setCopy] = useState<"ready" | "pending" | "copied" | "manual">("ready");
  const [checksum, setChecksum] = useState(false);

  async function share(isChecksum: boolean) {
    setChecksum(isChecksum);
    setCopy("pending");
    try {
      await navigator.clipboard.writeText(isChecksum ? target.sha256 : links.quality);
      setCopy("copied");
    } catch { setCopy("manual"); }
  }

  return <>
    <div className="space-y-1 text-sm">
      <h3 className="break-all font-mono font-semibold">{target.file}</h3>
      <p>Snapshot · {target.status} · {target.rows.toLocaleString("en-US")} rows ·{" "}
        <time className="whitespace-nowrap" dateTime={target.updated}>{target.updated.slice(0, 10)} UTC</time></p>
      <p className="break-all">Expected SHA-256 · <code>{target.sha256}</code></p>
      <div className="flex flex-wrap items-center gap-x-4">
        <a className={textLink + " py-3"} href={"/data/quality/report?" +
          new URLSearchParams({ dataset: target.slug, season: String(target.year) })}>Prepare an issue</a>
        <a className={textLink + " py-3"} href={target.url}>Download {target.year} CSV</a>
        <Link className={textLink + " py-3"} prefetch={false} href={links.catalog}>View catalog</Link>
        <Link className={textLink + " py-3"} prefetch={false} href={links.coverage}>Field coverage</Link>
        <a className={textLink + " py-3"} href={links.path + "&triage=1#changes"}>Review season changes</a>
        <a className={textLink + " py-3"} download={target.file + ".sha256"}
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(checksumLine(target))}>Download .sha256</a>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={outline} disabled={copy === "pending"} onClick={() => share(true)}>Copy SHA-256</button>
        <button type="button" className={outline} disabled={copy === "pending"} onClick={() => share(false)}>Copy verification link</button>
      </div>
      <p role="status">{copy === "copied" ? (checksum ? "SHA-256 copied." : "Release link copied.") :
        copy === "manual" ? "Select and copy the text below." : ""}</p>
      {copy === "manual" && <input readOnly aria-label={checksum ? "SHA-256 to copy" : "Link to copy"}
        className={input} value={checksum ? target.sha256 : links.quality}
        onFocus={e => e.currentTarget.select()} />}
    </div>
    <div className="space-y-2 border-t pt-3">
      <p className="text-sm">Checks run on this device. {method === "sidecar"
        ? <>Choose a single UTF-8 checksum entry up to {sidecarLimitKiB} KiB. This checks the digest only.</>
        : <>For CSVs over {fileLimitMiB} MiB, paste a checksum or choose a checksum file.</>}</p>
      <fieldset className="flex flex-wrap gap-x-4 text-sm">
        <legend className="sr-only">Verification method</legend>
        {(["file", "paste", "sidecar"] as const).map(m => <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2">
          <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />
          {methods[m]}
        </label>)}
      </fieldset>
      <Compare releases={releases} key={method} target={target} method={method} />
    </div>
  </>;
}

export default function ReleaseVerifier({ slug, year, releases }: {
  slug: string; year: string; releases: PublicRelease[];
}) {
  const options = [...new Map(releases.map(release => [release.slug, release.name]))];
  const [target, select] = useState(() => releases.find(r => r.slug === slug && String(r.year) === year) ?? releases[0]);
  function choose(next?: PublicRelease) {
    if (!next) return;
    select(next);
    window.history.replaceState(null, "", releaseLinks(next).path);
  }

  return <section className={panel} aria-labelledby="verify-title">
    <h2 id="verify-title" tabIndex={-1} className="scroll-mt-24 font-headline text-xl font-bold uppercase">Verify a download</h2>
    <div className="grid gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_9rem]">
      <label className="grid min-w-0 gap-1">Dataset
        <select className={input} value={target.slug} onChange={e => {
          const matches = releases.filter(r => r.slug === e.target.value);
          choose(matches.find(r => r.year === target.year) ?? matches[0]);
        }}>
          {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Season
        <select className={input} value={target.year}
          onChange={e => choose(releases.find(r => r.slug === target.slug && r.year === Number(e.target.value)))}>
          {releases.filter(r => r.slug === target.slug).map(r => <option key={r.year}>{r.year}</option>)}
        </select>
      </label>
    </div>
    <VerifyRelease releases={releases} key={target.url} target={target} />
  </section>;
}
