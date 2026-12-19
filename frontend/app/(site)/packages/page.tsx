import { Suspense } from "react";
import type { Metadata } from "next";
import { connectToDatabase } from "@lib/mongodb";
import pageMeta from "@content/meta";
import PageHeader from "@components/site/PageHeader";
import { loadDirectory } from "@lib/packageDirectory";
import { packageOrder } from "@lib/packageOrder";
import { loadEcosystemSummary, pipelinesByPackage } from "@lib/ecosystemStatus";
import PackagesClient from "./PackagesClient";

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
  // read once here and handed down as a plain map — never per card, never from the client.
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

  const pyPackages = pkgs
    .filter((pkg) => pkg.repoType === "Python")
    .sort(packageOrder);
  const rPackages = pkgs
    .filter((pkg) => pkg.repoType === "R" && pkg.title !== "sportsdataverse")
    .sort(packageOrder);
  const rversePackages = pkgs.filter(
    (pkg) => pkg.repoType === "R" && pkg.title === "sportsdataverse"
  );
  const jsPackages = pkgs
    .filter((pkg) => pkg.repoType === "Node.js")
    .sort(packageOrder);

  return (
    <PackagesClient
      rPackages={rPackages}
      rversePackages={rversePackages}
      pyPackages={pyPackages}
      jsPackages={jsPackages}
      pipelines={pipelinesByPackage(await summary)}
    />
  );
}
