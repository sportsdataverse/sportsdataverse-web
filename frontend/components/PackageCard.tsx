import { Suspense, use } from "react";
import StaticPicture from "@components/StaticPicture";
import StatusChip, { STATE_TONE } from "@components/site/StatusChip";
import { stateLabel, worstPipeline } from "@lib/ecosystemStatus";
import type { DirectoryPackage, DirectoryStatus } from "@lib/packageCards";

const link = "inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4 focus-visible:outline-2";
const logoHosts = new Set(["raw.githubusercontent.com", "avatars.githubusercontent.com", "res.cloudinary.com", "i.imgur.com", "imgur.com"]);

function Status({ status, id, name }: { status: DirectoryStatus; id: string; name: string }) {
  const data = use(status);
  if (!data) return <p>Snapshot unavailable. <a className={link} href="/status">Check status</a></p>;
  const pipelines = data[id] ?? [];
  const worst = worstPipeline(pipelines);
  if (!worst) return <p>No producer mapped in this snapshot.</p>;
  return <details>
    <summary className="cursor-pointer py-2 font-medium">Pipelines<span className="sr-only"> for {name} · highest concern</span>
      {" "}<StatusChip tone={STATE_TONE[worst.state]}>{stateLabel(worst.state)}</StatusChip>
    </summary>
    <ul className="divide-y">
    {[worst, ...pipelines.filter(p => p !== worst)].map(p =>
      <li key={p.repo}>
        <a href={"/status#" + p.anchor} className="inline-flex min-h-11 flex-wrap items-center gap-2 underline underline-offset-4">
          {p.label} <StatusChip tone={STATE_TONE[p.state]}>{stateLabel(p.state)}</StatusChip>
        </a>
      </li>)}
    </ul>
  </details>;
}

export default function PackageCard({ pkg, status }: { pkg: DirectoryPackage; status: DirectoryStatus }) {
  const { title, repoType, docsHref, sourceHref, releaseHref, dataRepoHref, sheet, extraSheets, cran, doi, logoHref } = pkg;
  const name = title + " · " + repoType;
  const logo = logoHref && logoHref.startsWith("https://") && logoHosts.has(new URL(logoHref).hostname);
  return <article className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3 text-card-foreground wrap-anywhere sm:p-5">
    <div className="flex items-center gap-3">
      {logo && <StaticPicture src={logoHref} alt="" width={120} height={139}
        sizes="(max-width: 639px) 40px, 64px" className="size-10 shrink-0 object-contain sm:size-16"/>}
      <div className="min-w-0">
        <h3 className="font-barlow text-lg font-semibold leading-tight sm:text-2xl">
          {repoType === "R" ? "{" + title + "}" : title}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">{repoType} · {pkg.sports}</p>
      </div>
    </div>
    {pkg.content && <p className="text-sm">{pkg.content}</p>}
    <div className="flex flex-wrap gap-x-4 text-sm">
      {docsHref && <a href={docsHref} aria-label={name + " docs"} className={link}>Docs</a>}
      {sourceHref && <a href={sourceHref} aria-label={name + " source code"} className={link}>Source</a>}
      {releaseHref && <a href={releaseHref} aria-label={name + " release"} className={link}>Release</a>}
      {dataRepoHref && <a href={dataRepoHref} aria-label={name + " data repository"} className={link}>Data</a>}
      {sheet && <a href={sheet} download aria-label={name + " PDF cheat sheet"} className={link}>PDF cheat sheet</a>}
      {extraSheets.map(s => <a key={s.href} href={s.href} download aria-label={name + " " + s.label + " (PDF)"} className={link}>{s.label}</a>)}
      {cran && <a href={cran} aria-label={name + " on CRAN"} className={link}>CRAN</a>}
      {doi && <a href={"https://doi.org/" + doi} aria-label={name + " DOI " + doi} className={link}>DOI</a>}
    </div>
    <div className="min-h-11 text-sm">
      <Suspense fallback={<p>Loading pipeline status…</p>}>
        <Status status={status} id={pkg._id} name={name}/>
      </Suspense>
    </div>
  </article>;
}
