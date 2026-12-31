import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import DatasetCatalog from "@components/site/DatasetCatalog";
import { catalogSelection } from "@lib/catalogView";

export const metadata = { title: "Dataset catalog" };

export default async function CatalogPage({ searchParams }: {
  searchParams: Promise<{ dataset?: string | string[]; season?: string | string[] }>;
}) {
  const initial = catalogSelection(await searchParams);
  return <PublicDataPage current="catalog" title="Dataset catalog"
    intro="Find free basketball samples and season CSVs.">
    {initial ? <DatasetCatalog key={initial.slug + initial.year} initial={initial} /> :
      <section className={panel}>
        <h2 className="text-xl font-bold">This release is unavailable</h2>
        <p>Choose a dataset and season from the public catalog to get an updated link.</p>
        <Link prefetch={false} className={textLink} href="/data/catalog">Browse all datasets</Link>
      </section>}
    <div className="flex flex-wrap gap-x-5">
      <a className={textLink + " inline-flex min-h-11 items-center"} href="/data/catalog/requirements">Plan required fields</a>
      <a className={textLink + " inline-flex min-h-11 items-center"} href="/data/rosters">Compare basketball rosters</a>
    </div>
  </PublicDataPage>;
}
