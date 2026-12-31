import { releaseAudit } from "@lib/releaseAudit";
import ChangeReview from "@components/site/ChangeReview";
import AuditHistory from "@components/site/AuditHistory";
import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import CatalogPreview from "@components/site/CatalogPreview";
import { releaseLinks } from "@lib/qualityView";
import ReleaseVerifier from "@components/site/ReleaseVerifier";
import { catalogSelection } from "@lib/catalogView";
import { qualityReports, releases, reportLink, checked } from "@lib/publicQuality";
import { archive, license } from "@lib/publicData";

export const metadata = { title: "Release quality and coverage" };
const heading = "font-headline text-xl font-bold uppercase";

export default async function QualityPage({ searchParams }: {
  searchParams: Promise<{ dataset?: string | string[]; season?: string | string[]; triage?: string | string[] }>;
}) {
  const audit = releaseAudit(releases);
  const search = await searchParams;
  const initial = catalogSelection(search);
  if (!initial) return <PublicDataPage current="quality" title="Release quality"
    intro="Select a public file to check its version.">
    <section className={panel}>
      <h2 className={heading}>This release is unavailable</h2>
      <Link className={textLink} href="/data/quality">Browse all releases</Link>
    </section>
  </PublicDataPage>;
  return <PublicDataPage current="quality" title="Release quality"
    intro="Check a download against the published CSV and review each season’s checks.">
    <ReleaseVerifier key={initial.slug + initial.year} {...initial} releases={releases} />
    <div className="flex flex-wrap gap-x-5">
      <Link className={textLink + " inline-flex min-h-11 items-center"} prefetch={false} href="/data/profile">Inspect a CSV for gaps and duplicates</Link>
      <Link className={textLink + " inline-flex min-h-11 items-center"} prefetch={false} href="/data/joins">Plan a join across two CSVs</Link>
    </div>
    <section className={panel}>
      <h2 className={heading}>Snapshot checked {checked.slice(0, 10)}</h2>
      <p>We compared each downloaded CSV with its published SHA-256 checksum and checked season values,
        sample columns and row counts. These checks cannot establish that every game or player is present.</p>
      <p>ESPN via <a className={textLink} href={archive + "#update-schedule"}>SportsDataverse</a>
        {" "}· <a className={textLink} href={license}>CC BY 4.0</a>. The producer schedule covers current seasons.
        Historical files may change after corrections. This report covers the versions below.</p>
      <p><Link className={textLink} prefetch={false} href="/data/models#validation">Check the field goal model’s validation results</Link></p>
      <p className="text-sm text-muted-foreground">Issue links open a public GitHub draft for the selected file.
        Include the field and a public source. Omit keys, account details and private logs.</p>
    </section>
    <section className={panel} id="audit">
      <h2 className={heading}>Release audit</h2>
      <p>{audit.length} files · {audit.filter(r => r.flags !== "None").length} flagged for review.
        Compare each file with its nearest earlier public season. A gap, reused digest or URL, or a row change
        of at least 5% warrants a closer look. These signals alone do not establish an error.</p>
      <a className={textLink + " inline-flex min-h-11 items-center"} download="release-audit.csv"
        href="/data/quality/audit.csv">Save release audit (CSV)</a>
      <AuditHistory files={releases} changes={audit.map(r => ({
        prior: r.prior_year, delta: r.row_change, percent: r.percent_change,
        gap: r.intervening_seasons, age: r.days_at_snapshot, flags: r.flags,
      }))} />
    </section>
    {search.triage === "1" && <ChangeReview {...initial} />}
    {qualityReports.map(({ dataset, rows, cadence }) =>
      <section key={dataset.slug} id={dataset.slug} className={panel + " scroll-mt-24 [&_h3]:font-sans"}>
        <h2 className={heading}>{dataset.league} — {dataset.title}</h2>
        <p className="text-sm text-muted-foreground">{cadence}</p>
        <CatalogPreview heading="h3" label="Checks by season" rows={rows} />
        {dataset.slug === "nba-schedule" && <p>Lookup includes completed games only and omits postponed records.</p>}
        <details>
          <summary className="cursor-pointer py-3 font-semibold">Check a version or report an issue</summary>
          <ul className="divide-y">{dataset.releases.map(r => <li key={r.year} className="space-y-1 py-3 text-sm">
            <div className="flex flex-wrap justify-between gap-x-3 [&>a]:py-3">
              <a className={textLink} href={r.url}>{r.file}</a>
              <a className={textLink} href={releaseLinks({ slug: dataset.slug, year: r.year }).path + "#verify-title"}>
                Verify {r.year}
              </a>
              <a className={textLink} href={reportLink(dataset.tag, r.year)!}>Report a {r.year} issue</a>
            </div>
            <code className="break-all">SHA-256 · {r.sha256}</code>
          </li>)}</ul>
        </details>
      </section>)}
  </PublicDataPage>;
}
