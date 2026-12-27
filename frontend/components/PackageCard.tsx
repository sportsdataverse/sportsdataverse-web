import Image from "next/image";
import Link from "next/link";
import { FileText, Database, FileDown, CircleCheck, CircleDot, CircleHelp, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { LuGithub } from "react-icons/lu";
import { buttonVariants } from "@components/ui/buttonVariants";
import StatusChip, { STATE_TONE } from "@components/site/StatusChip";
import { cheatsheetHref } from "@lib/cheatsheets";
import { stateLabel, worstPipeline, type PipelineLink, type ProducerState } from "@lib/ecosystemStatus";
import { cranDoi, cranHref } from "@lib/packageOrder";
import type { PublicPackage } from "@lib/packageVisibility";

const outlinePill =
  "rounded-full border border-primary/40 px-2 py-0.5 text-xs font-semibold tracking-wide text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

// ponytail: a flat cap keeps a many-producer card (the py/js metapackages read ~17) short; the rest are on /status
const MAX_PIPELINES = 4;

/**
 * The state of each producer whose releases this package reads, as the same chip /status shows,
 * linked to its /status group. Each chip is captioned with its producer's label (hoopR reads four
 * basketball producers).
 */
function Pipelines({ pipelines }: { pipelines: PipelineLink[] }) {
  return (
    <ul className="hidden w-full sm:flex flex-col items-center gap-1">
      {pipelines.slice(0, MAX_PIPELINES).map((p) => (
        <li key={p.repo} className="flex flex-wrap items-center justify-center gap-x-1.5 text-center">
          <span className="text-xs text-muted-foreground">{p.label}</span>
          <Link
            prefetch={false}
            href={`/status#${p.anchor}`}
            aria-label={`${p.label} data pipeline: ${stateLabel(p.state)}`}
            className="inline-flex min-h-6 items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <StatusChip tone={STATE_TONE[p.state]}>{stateLabel(p.state)}</StatusChip>
          </Link>
        </li>
      ))}
      {pipelines.length > MAX_PIPELINES ? (
        <li>
          <Link prefetch={false} href="/status#producers" className="inline-flex min-h-6 items-center text-xs text-accent underline-offset-4 hover:underline">
            +{pipelines.length - MAX_PIPELINES} more data pipelines
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

/** One shape per pipeline state, in the state's own status-* ink: a status never carries meaning by hue alone. */
const STATE_ICON: Record<ProducerState, { Icon: LucideIcon; ink: string }> = {
  fresh: { Icon: CircleCheck, ink: "text-status-success-ink dark:text-status-success" },
  idle: { Icon: CircleDot, ink: "text-status-scheduled-ink dark:text-status-scheduled" },
  stale: { Icon: TriangleAlert, ink: "text-status-running-ink dark:text-status-running" },
  failing: { Icon: CircleX, ink: "text-status-failed-ink dark:text-status-failed" },
  unknown: { Icon: CircleHelp, ink: "text-status-cancelled-ink dark:text-status-cancelled" },
};

const cardIcon = buttonVariants({ variant: "ghost", size: "icon", className: "max-sm:size-8 max-sm:text-muted-foreground" });
const desktopIcon = buttonVariants({ variant: "ghost", size: "icon", className: "max-sm:hidden" });

/** One DOM tree across breakpoints. The phone layout places actions beside the
 * title, while desktop puts them below the description and pipeline list. */
export default function PackageCard({ pkg, pipelines = [] }: {
  pkg: PublicPackage;
  pipelines?: PipelineLink[];
}) {
  const worst = worstPipeline(pipelines);
  const status = worst && STATE_ICON[worst.state];
  const cheatsheet = cheatsheetHref(pkg.title, pkg.repoType);
  const cran = cranHref(pkg);
  const doi = cranDoi(pkg);
  const logo = pkg.logoHref ? (
    <Image src={pkg.logoHref} alt="" width={120} height={139}
      className="size-10 object-contain sm:h-auto sm:w-auto" />
  ) : null;
  const position = "col-start-1 row-start-1 row-span-3 self-start sm:self-center";
  return (
    <div className="group relative grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-md border border-border bg-card p-3 text-card-foreground sm:flex sm:h-full sm:flex-col sm:gap-3 sm:overflow-hidden sm:rounded-xl sm:border-transparent sm:bg-card/90 sm:p-6 sm:shadow-sm sm:backdrop-blur sm:transition-all sm:duration-300 sm:hover:-translate-y-1 sm:hover:border-primary/40 sm:hover:shadow-xl">
      <span className="absolute inset-x-0 top-0 hidden h-0.5 bg-primary/60 sm:block" />
      <h3 className="col-start-2 row-start-1 min-w-0 wrap-anywhere font-barlow text-lg font-semibold leading-6 max-[24rem]:col-span-2 sm:text-2xl sm:leading-snug sm:tracking-tight">
        {pkg.repoType === "R" ? `{${pkg.title}}` : pkg.title}
      </h3>
      {logo && pkg.docsHref ? (
        <a href={pkg.docsHref} aria-label={`${pkg.title} documentation`}
          className={`${position} transition-transform duration-300 group-hover:scale-105`}>
          {logo}
        </a>
      ) : logo ? <div className={position}>{logo}</div> : null}
      <p className="col-span-2 col-start-2 row-start-2 font-mono text-xs leading-4 text-muted-foreground sm:hidden">
        {[pkg.repoType, pkg.sports].filter(Boolean).join(" · ")}
      </p>
      {pkg.repoType || cran ? (
        <div className="hidden flex-wrap items-center justify-center gap-1.5 sm:flex">
          {pkg.repoType ? (
            <span className="rounded-full bg-primary/10 px-3 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
              {pkg.sports} &middot; {pkg.repoType}
            </span>
          ) : null}
          {cran && doi ? (
            <span className="inline-flex gap-1.5">
              <a href={cran} aria-label={`${pkg.title} on CRAN`} className={outlinePill}>CRAN</a>
              <a href={`https://doi.org/${doi}`} title={`DOI ${doi}`} aria-label={`DOI ${doi}`} className={outlinePill}>DOI</a>
            </span>
          ) : null}
        </div>
      ) : null}
      {pipelines.length > 0 ? <Pipelines pipelines={pipelines} /> : null}
      {pkg.content ? (
        <p className="col-span-2 col-start-2 row-start-3 mt-1 line-clamp-2 text-sm text-muted-foreground sm:mt-0 sm:line-clamp-none sm:text-center sm:font-inter">
          {pkg.content}
        </p>
      ) : null}
      <div className="col-start-3 row-start-1 flex items-center justify-center gap-1 max-[24rem]:col-span-2 max-[24rem]:col-start-2 max-[24rem]:row-start-4 max-[24rem]:mt-1 max-[24rem]:justify-start sm:mt-auto sm:pt-2">
        {pkg.docsHref ? (
          <a href={pkg.docsHref} aria-label={`${pkg.title} documentation`} className={cardIcon}>
            <FileText />
          </a>
        ) : null}
        {pkg.sourceHref ? (
          <a href={pkg.sourceHref} aria-label={`${pkg.title} source code`} className={`${cardIcon} sm:order-first`}>
            <LuGithub />
          </a>
        ) : null}
        {worst && status ? (
          <Link prefetch={false} href={`/status#${worst.anchor}`}
            aria-label={`${worst.label} data pipeline: ${stateLabel(worst.state)}`}
            title={`${worst.label} data pipeline: ${stateLabel(worst.state)}`}
            className={`${cardIcon} sm:hidden`}>
            <status.Icon aria-hidden className={status.ink} />
          </Link>
        ) : null}
        {pkg.dataRepoHref ? (
          <a href={pkg.dataRepoHref} className={desktopIcon} aria-label="Data repository">
            <Database />
          </a>
        ) : null}
        {cheatsheet ? (
          <a href={cheatsheet} download className={desktopIcon} aria-label="Cheat sheet (PDF)">
            <FileDown />
          </a>
        ) : null}
      </div>
    </div>
  );
}
