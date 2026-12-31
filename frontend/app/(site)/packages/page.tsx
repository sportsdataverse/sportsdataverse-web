import { Suspense } from "react";
import type { Metadata } from "next";
import { connectToDatabase } from "@lib/mongodb";
import pageMeta from "@content/meta";
import PageHeader from "@components/site/PageHeader";
import { timedRead } from "@lib/optionalRead";
import { loadPackages } from "@lib/packageDirectory";
import { directorySections, directoryStatus } from "@lib/packageCards";
import { loadEcosystemSummary } from "@lib/ecosystemStatus";
import { directoryFilters, packageLink } from "@lib/packageFilters";
import PackagesClient from "./PackagesClient";

export const metadata: Metadata = {
  title: pageMeta.packages.title,
  description: pageMeta.packages.description,
  keywords: pageMeta.packages.keywords,
  openGraph: { images: [{ url: pageMeta.packages.image }] },
};

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function PackagesPage({ searchParams }: Props) {
  return <div className="mx-auto max-w-6xl px-4 pb-16">
    <PageHeader title="Packages">
      Find free, open-source sports libraries for Python, R and Node.js. Search by sport or package name and see which libraries include documentation, data and printable guides.
    </PageHeader>
    <nav aria-label="Package resources" className="flex flex-wrap gap-x-5 text-sm font-medium text-primary underline underline-offset-4">
      <a className="inline-flex min-h-11 items-center" href="#directory">Find a package</a>
      <a className="inline-flex min-h-11 items-center" href="/cheatsheets">Cheat sheets</a>
      <a className="inline-flex min-h-11 items-center" href="/status#producers">Data status</a>
    </nav>
    <div id="directory" tabIndex={-1} className="min-h-screen scroll-mt-24 pt-4">
      <Suspense fallback={<p className="text-muted-foreground" role="status">Loading packages…</p>}>
        <Directory searchParams={searchParams} />
      </Suspense>
    </div>
  </div>;
}

async function Directory({ searchParams }: Props) {
  const summary = timedRead("Ecosystem summary", loadEcosystemSummary);
  const packages = await loadPackages(connectToDatabase, "directory");
  const sections = directorySections(packages);
  const initial = directoryFilters(await searchParams);
  return <>
    {packages === null && <p className="mb-3 border-l-2 border-primary pl-3 text-sm" role="status">
      The package directory is temporarily unavailable. Showing three installation examples from the public guide.
      {" "}<a className="underline" href={packageLink(initial).split("#")[0]}>Try again</a>
    </p>}
    {packages?.length === 0 && <p className="mb-3" role="status">No public packages are listed yet.</p>}
    <PackagesClient key={packageLink(initial)} sections={sections} status={directoryStatus(sections, summary)}
      examples={packages === null} initial={initial}/>
  </>;
}
