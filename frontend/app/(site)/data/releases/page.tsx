import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import { archive, datasets, license } from "@lib/publicData";
import { packages } from "@lib/publicPackages";

export const metadata = { title: "Open packages and season releases" };

export default function ArchivePage() {
  return <PublicDataPage current="releases" title="Open releases"
    intro="Download season files or install the open-source packages. Both work without a SportsDataverse account or API key.">
    <section className={panel}>
      <h2 className="text-xl font-bold">Basketball season files</h2>
      <p className="text-sm">ESPN via <a className={textLink} href={archive}>SportsDataverse</a>
        {" "}· <a href={license} className={textLink}>CC BY 4.0</a>. Credit the source and describe your changes.</p>
      <ul className="divide-y">{datasets.map(d => <li key={d.slug} id={d.slug}
        className="flex scroll-mt-24 flex-wrap justify-between gap-3 py-4">
        <strong>{d.league} · {d.title}</strong>
        <div className="flex flex-wrap gap-4">{d.releases.map(r =>
          <a key={r.year} href={r.url} title={r.file} className={textLink}>{r.year} CSV</a>)}</div>
      </li>)}</ul>
      <a className={textLink} href={archive + "/releases"}>Browse all public releases on GitHub</a>
    </section>
    <h2 className="text-2xl font-bold">Read a season in code</h2>
    <p>These examples download a full NBA season. Install once, then run the example in R, Python or a Node.js module.</p>
    {packages.map(p => <article key={p.language} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold">{p.language}</h3>
        <div className="flex flex-wrap gap-4 text-sm">
          <a href={p.repo} className={textLink}>Repository</a>
          <a href={p.source} className={textLink}>{p.version}</a>
          <a href={p.terms} className={textLink}>MIT license</a>
        </div>
      </div>
      <p className="text-sm font-semibold">Install</p>
      <pre className="overflow-auto rounded-md bg-muted p-3 text-sm">{p.command}</pre>
      <p className="text-sm font-semibold">Read the first three rows</p>
      <pre className="overflow-auto rounded-md bg-muted p-3 text-sm">{p.example}</pre>
    </article>)}
  </PublicDataPage>;
}
