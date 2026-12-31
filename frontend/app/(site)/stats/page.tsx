import type { Metadata } from "next";
import Link from "next/link";
import pageMeta from "@content/meta";
import PageHeader from "@components/site/PageHeader";
import { tickerPackages } from "@lib/tickerReads";
import { warehouseSnapshot } from "@lib/siteFacts";
import { warehouseFigures } from "@lib/warehouseFigures";
import StatsCard from "@components/Stats/StatsCard";
import StatsClient from "./StatsClient";

export const metadata: Metadata = {
  title: pageMeta.stats.title,
  description:
    "The SportsDataverse by the numbers: warehouse rows, leagues, datasets, and the GitHub footprint.",
  keywords: pageMeta.stats.keywords,
  openGraph: { images: [{ url: pageMeta.stats.image }] },
};

/** Re-read the live sources at most once an hour. */
export const revalidate = 3600;

export default async function StatsPage() {
  // The same snapshot the ticker, the home hero and /about read (lib/siteFacts), so they cannot disagree.
  const snapshot = await warehouseSnapshot();
  const packages = tickerPackages();
  const { tiles, asOf } = warehouseFigures({ ...snapshot, packages: packages?.count ?? null });

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <PageHeader title="By the numbers">
        The scoreboard for the whole operation â€” the open data warehouse first,
        the GitHub footprint second.
      </PageHeader>

      <section className="mt-10">
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide">
            The warehouse
          </h2>
          <p className="font-mono text-xs text-muted-foreground">
            {asOf
              ? `as of ${asOf} Â· data.sportsdataverse.org`
              : snapshot.releaseTags != null || packages != null
                ? "warehouse heartbeat unavailable"
                : "live figures unavailable"}
          </p>
        </div>
        <div className="my-6 grid gap-5 xs:grid-cols-2 sm:!grid-cols-3 xl:!grid-cols-5">
          {tiles.map((tile) => (
            <StatsCard
              key={tile.title}
              title={tile.title}
              value={tile.value}
              error={tile.value === "â€”"}
            />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {packages ? `Package count as of ${packages.asOf.slice(0, 10)} UTC. ` : "Package count unavailable. "}
          <Link href="/packages" className="text-accent underline underline-offset-4">
            Browse current packages
          </Link>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          How fresh is it?{" "}
          <Link href="/status" className="text-accent underline underline-offset-4">
            Release freshness and pipeline status
          </Link>
          , from a nightly snapshot.
        </p>
      </section>

      <StatsClient />
    </div>
  );
}
