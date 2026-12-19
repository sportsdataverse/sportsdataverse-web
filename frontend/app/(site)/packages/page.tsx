import { Suspense } from "react";
import type { Metadata } from "next";
import { connectToDatabase } from "@lib/mongodb";
import pageMeta from "@content/meta";
import PageHeader from "@components/site/PageHeader";
import { loadDirectory } from "@lib/packageDirectory";
import { isFlagship, packageOrder } from "@lib/packageOrder";
import { loadEcosystemSummary, pipelinesByPackage, pipelinesForPackage } from "@lib/ecosystemStatus";
import { Search } from "lucide-react";
import { Input } from "@components/ui/input";
import PackageCard from "@components/PackageCard";
import StaticPicture from "@components/StaticPicture";
import sdvBlue from "@public/images/sdv-blue-banner.png";
import PackagesClient, { type DirectorySection } from "./PackagesClient";

export const metadata: Metadata = {
  title: pageMeta.packages.title,
  description: pageMeta.packages.description,
  keywords: pageMeta.packages.keywords,
  openGraph: { images: [{ url: pageMeta.packages.image }] },
};

// Mongo-backed, per-request (was getServerSideProps).
export const dynamic = "force-dynamic";

export default function PackagesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <PageHeader title="Packages">
        Every SportsDataverse library, by ecosystem — the flagship
        sportsdataverse package leads each section. All open source, all free.
      </PageHeader>
      <Suspense fallback={
        <div className="mt-8 min-h-screen" role="status">
          <p className="text-muted-foreground">Loading packages…</p>
        </div>
      }>
        <Directory />
      </Suspense>
    </div>
  );
}

async function Directory() {
  // The public status snapshot (fetch-cached for an hour; null → no badges),
  // read once for all cards.
  const summary = loadEcosystemSummary();
  const pkgs = await loadDirectory(connectToDatabase);
  if (pkgs === null) {
    return (
      // Keep the fallback height so a timeout never pulls the footer into view.
      <p className="mt-8 min-h-screen" role="status">
        The package directory is temporarily unavailable.{" "}
        <a className="underline" href="/packages">Try again</a>
      </p>
    );
  }

  const pipelines = pipelinesByPackage(await summary);
  // PackageCard is a client boundary. Next renders it into the initial HTML
  // but serializes just its props for subsequent filtering, not every icon.
  const sections: DirectorySection[] = [
    { title: "Python", note: "pip / conda" },
    { title: "R", note: "CRAN / r-universe" },
    { title: "Node.js", note: "npm" },
  ].map(({ title, note }) => ({
    title,
    note,
    items: pkgs
      .filter((pkg) => pkg.repoType === title)
      .sort(packageOrder)
      .map((pkg) => ({
        flagship: isFlagship(pkg),
        search: `${pkg.title} ${pkg.sports} ${pkg.content}`.toLowerCase(),
        card: <PackageCard key={pkg._id} pkg={pkg} pipelines={pipelinesForPackage(pipelines, pkg)} />,
      })),
  }));

  return (
    <PackagesClient
      sections={sections}
      search={
        <>
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, sport, or description…"
            className="pl-8"
            aria-label="Search packages"
          />
        </>
      }
      banner={
        <StaticPicture
          src={sdvBlue}
          alt="SportsDataverse banner"
          className="hidden h-10 w-auto rounded md:block"
          quality={75}
        />
      }
    />
  );
}
