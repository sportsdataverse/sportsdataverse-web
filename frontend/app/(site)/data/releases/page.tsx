import ReleaseHistory from "@components/site/ReleaseHistory";
import { editions, editionId } from "@lib/releaseHistory";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import ReleasePlan from "@components/site/ReleasePlan";
import { releases } from "@lib/publicQuality";
import { parsePlan, planFile } from "@lib/releasePlan";
import { archive, license } from "@lib/publicData";
import { packages } from "@lib/publicPackages";

export const metadata = { title: "Open packages and season releases" };
const files = releases.filter(r => !editions.some(e => e.slug === r.slug && e.year === r.year &&
  e.sha256 === r.sha256 && e.status !== "verified")).map(planFile);

export default async function ArchivePage({ searchParams }: {
  searchParams: Promise<{ files?: string | string[]; edition?: string | string[] }>;
}) {
  const query = await searchParams;
  const initial = parsePlan(query.files, files);
  const edition = editions.find(e => editionId(e) === query.edition);
  return <PublicDataPage current="releases" title="Open releases"
    intro="Download season files or install the open-source packages. Both work without a SportsDataverse account or API key.">
    <section className={panel}>
      <h2 className="font-headline text-xl font-bold">Basketball season files</h2>
      <p className="text-sm">ESPN via <a className={textLink} href={archive}>SportsDataverse</a>
        {" "}· <a href={license} className={textLink}>CC BY 4.0</a>. Credit the source and describe your changes.</p>
      <ReleasePlan key={JSON.stringify(initial)} initial={initial} edition={edition && editionId(edition)} releases={files} license={license} />
      <a className={textLink + " block text-sm"} href={archive + "/releases"}>Browse all public releases on GitHub</a>
    </section>
    <ReleaseHistory id={query.edition} />
    <h2 className="font-headline text-2xl font-bold">Read a season in code</h2>
    <p>These examples download a full NBA season. Install once, then run the example in R, Python or a Node.js module.</p>
    {packages.map(p => <article key={p.language} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-headline text-lg font-bold">{p.language}</h3>
        <div className="flex flex-wrap gap-4 text-sm">
          <a href={p.repo} className={textLink}>Repository</a>
          <a href={p.source} className={textLink}>{p.version}</a>
          <a href={p.terms} className={textLink}>MIT license</a>
        </div>
      </div>
      <p className="text-sm font-semibold">Install</p>
      <pre className="whitespace-pre-wrap wrap-anywhere rounded-md bg-muted p-3 text-sm">{p.command}</pre>
      <p className="text-sm font-semibold">Read the first three rows</p>
      <pre className="whitespace-pre-wrap wrap-anywhere rounded-md bg-muted p-3 text-sm">{p.example}</pre>
    </article>)}
  </PublicDataPage>;
}
