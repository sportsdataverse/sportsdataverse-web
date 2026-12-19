"use client";

import { useMemo, useState } from "react";
import useSWR, { mutate as swrMutate } from "swr";
import { X } from "lucide-react";
import { timeAgo } from "@components/platform/widgets";
import type { BookmarkDoc } from "@lib/platform/schemas";
import { EMPTY_GRID, exploreLinkMoved, type ExploreView, type GridView } from "@lib/platform/viewState";
import { releaseAssetsFetcher } from "@lib/platform/queryRun";
import { exploreSelection } from "@lib/platform/exploreSelection";
import ExploreQuery from "@components/platform/ExploreQuery";

const DATA_REPO = "sportsdataverse/sportsdataverse-data";

export type DatasetOption = { tag: string; sport: string; updated: string | null };

type ExploreProps = {
  datasets: DatasetOption[];
  error: string | null;
  /** View state parsed from the URL (a shared link). */
  initial: ExploreView;
  /** The preview grid's sort / column filters / tint, from the URL's grid.* keys. */
  initialGrid: GridView;
};

export default function ExploreClient({ datasets, error, initial, initialGrid }: ExploreProps) {
  const [selection, setSelection] = useState<{
    view: ExploreView;
    bookmark: BookmarkDoc | null;
    revision: number;
  }>({ view: initial, bookmark: null, revision: 0 });
  const { view, bookmark, revision } = selection;
  const { tag } = view;
  const [limit, setLimit] = useState(initial.limit);
  const [tint, setTint] = useState(initialGrid.tint);

  const { data: assets, error: assetsError, isLoading: assetsLoading } = useSWR(
    tag
      ? `/api/platform/datasets/assets?repo=${encodeURIComponent(DATA_REPO)}&tag=${encodeURIComponent(tag)}`
      : null,
    releaseAssetsFetcher
  );

  const { data: bookmarks } = useSWR(
    "/api/platform/bookmarks",
    async (url: string) => {
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Request failed");
      return data.message as BookmarkDoc[];
    }
  );
  async function removeBookmark(id: string) {
    await fetch(`/api/platform/bookmarks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await swrMutate("/api/platform/bookmarks");
  }

  const grouped = useMemo(() => {
    const bySport = new Map<string, DatasetOption[]>();
    for (const d of datasets) {
      const bucket = bySport.get(d.sport);
      if (bucket) bucket.push(d);
      else bySport.set(d.sport, [d]);
    }
    return Array.from(bySport.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [datasets]);

  const { tables, table, seasons, season, picked, missing } = useMemo(
    () => exploreSelection(assets ?? [], view, bookmark?.assets),
    [assets, view, bookmark]
  );
  const moved = assets && !bookmark && exploreLinkMoved(view, table, season);
  const resolved = {
    tag, limit,
    table: assets ? table : view.table,
    season: assets ? season : view.season,
    filters: moved ? [] : view.filters,
    sql: moved ? "" : view.sql,
  };

  function select(tag: string, table = "", season = "", bookmark: BookmarkDoc | null = null) {
    setSelection({
      view: { tag, table, season, limit, filters: [], sql: bookmark?.sql ?? "" },
      bookmark,
      revision: revision + 1,
    });
  }

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold tracking-tight">Explore</h1>
      </div>
      <p className="mb-6 font-inter text-sm text-muted-foreground">
        Query and export the org&apos;s release datasets — pick a dataset, choose season
        files, filter, preview, download CSV. Queries run in your browser via DuckDB;
        only the row groups you touch are downloaded.
      </p>

      {error ? (
        <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 font-inter text-sm text-destructive">
          Failed to load the dataset catalog: {error}
        </div>
      ) : null}

      {bookmarks && bookmarks.length > 0 ? (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="font-inter text-sm text-muted-foreground">Saved:</span>
          {bookmarks.map((b) => (
            <span
              key={b._id}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
            >
              <button onClick={() => select(b.tag, "", "", b)} title={`${b.tag} · ${b.assets.length} file(s)`}>
                {b.name}
              </button>
              <button
                onClick={() => removeBookmark(b._id)}
                aria-label={`Delete saved query ${b.name}`}
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {/* Step 1 — dataset */}
      <h2 className="mb-2 font-barlow text-lg font-semibold">1 · Dataset</h2>
      <select
        value={tag}
        onChange={(e) => select(e.target.value)}
        className="mb-6 w-full max-w-xl rounded-md border border-input bg-card px-3 py-2 font-inter text-sm"
      >
        <option value="">Select a dataset…</option>
        {tag && !datasets.some(d => d.tag === tag) ? <option value={tag}>{tag}</option> : null}
        {grouped.map(([sport, options]) => (
          <optgroup key={sport} label={sport.toUpperCase()}>
            {options.map((d) => (
              <option key={d.tag} value={d.tag} suppressHydrationWarning>
                {d.tag} · updated {timeAgo(d.updated)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>

      {/* Step 2 — table + season (partition) */}
      {tag ? (
        <>
          <h2 className="mb-2 font-barlow text-lg font-semibold">2 · Season</h2>
          {assetsError ? (
            <p className="mb-4 font-inter text-sm text-destructive">
              {assetsError.message}
            </p>
          ) : assetsLoading ? (
            <p className="mb-4 font-inter text-sm text-muted-foreground">Loading release…</p>
          ) : missing.length ? (
            <div role="alert" className="mb-4 break-all font-inter text-sm text-destructive">
              Saved files unavailable: {missing.join(", ")}.{" "}
              <button className="underline" onClick={() => select(tag)}>Choose another file</button>
            </div>
          ) : tables.length === 0 ? (
            <p className="mb-4 font-inter text-sm text-muted-foreground">
              No parquet/csv assets in this release.
            </p>
          ) : (
            <div className="mb-6 flex flex-wrap items-end gap-3">
              {tables.length > 1 ? (
                <label className="flex max-w-full flex-col gap-1 font-inter text-xs text-muted-foreground">
                  Table
                  <select
                    value={table}
                    onChange={(e) => select(tag, e.target.value, season)}
                    className="rounded-md border border-input bg-card px-2 py-1.5 font-mono text-sm text-foreground"
                  >
                    {tables.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="flex flex-col gap-1 font-inter text-xs text-muted-foreground">
                Season
                <select
                  value={season}
                  onChange={(e) => select(tag, table, e.target.value)}
                  disabled={seasons.length === 0}
                  className="rounded-md border border-input bg-card px-2 py-1.5 font-mono text-sm text-foreground"
                >
                  {seasons.length === 0 ? (
                    <option value="">full file</option>
                  ) : (
                    seasons.map((p) => (
                      <option key={p} value={p}>
                        {p.replace("_", "-")}
                      </option>
                    ))
                  )}
                </select>
              </label>
              {picked.length ? (
                <span className="break-all pb-1.5 font-mono text-xs text-muted-foreground">
                  {picked.join(", ")}
                </span>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      <ExploreQuery
        key={JSON.stringify([revision, resolved.table, resolved.season])}
        repo={DATA_REPO}
        picked={picked}
        initial={resolved}
        setLimit={setLimit}
        initialGrid={moved || revision ? { ...EMPTY_GRID, tint } : initialGrid}
        setTint={setTint}
      />
    </>
  );
}
