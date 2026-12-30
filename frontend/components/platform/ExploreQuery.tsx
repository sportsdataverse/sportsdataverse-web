import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { mutate } from "swr";
import { toast } from "sonner";
import { Bookmark, Download, Play, Plus, X } from "lucide-react";
import ResultsGrid from "@components/platform/ResultsGrid";
import { Button } from "@components/ui/button";
import { buildSql, type Filter } from "@lib/platform/exploreSql";
import { exploreSource } from "@lib/platform/gridQualifier";
import {
  exploreViewParams, gridViewParams, SQL_OP_BY_SUFFIX, SUFFIX_BY_SQL_OP, maxValueLength,
  type ExploreView, type GridView,
} from "@lib/platform/viewState";
import useUrlMirror from "@hooks/useUrlMirror";

const OPS = ["=", "!=", ">", ">=", "<", "<=", "contains", "one of"] as const;

type Props = {
  repo: string;
  picked: string[];
  initial: ExploreView;
  setLimit: (limit: number) => void;
  initialGrid: GridView;
  setTint: (tint: GridView["tint"]) => void;
};

type Engine = typeof import("@lib/platform/duckdb");
type Preview = Awaited<ReturnType<Engine["runExportableQuery"]>> & {
  source: ReturnType<typeof exploreSource>;
  params: string;
};

// A release refresh can replace CSV with parquet for the same season.
// Keep the user's draft and grid controls independent of file-specific state.
function useExploreDraft({ initial, initialGrid, setTint }: Props) {
  const { tag, table, season, limit } = initial;
  const [filters, setFilters] = useState<Filter[]>(() => initial.filters.length
    ? initial.filters.map(f => ({ ...f, op: SQL_OP_BY_SUFFIX[f.op] }))
    : [{ column: "", op: "=", value: "" }]);
  const [sql, setSql] = useState(initial.sql);
  const [sqlMode, setSqlMode] = useState(Boolean(initial.sql));
  const [gridView, setGridView] = useState(initialGrid);
  const onViewChange = useCallback((view: GridView) => {
    setGridView(view);
    setTint(view.tint);
  }, [setTint]);

  const pageParams = exploreViewParams({
    tag, table, season, limit,
    filters: sqlMode ? [] : filters
      .filter(f => f.column && f.value !== "")
      .map(f => ({ column: f.column, op: SUFFIX_BY_SQL_OP[f.op] ?? "", value: f.value })),
    sql: sqlMode ? sql : "",
  });
  return { params: pageParams.toString(), filters, setFilters, sql, setSql, sqlMode, setSqlMode, gridView, onViewChange };
}

export default function ExploreQuery(props: Props) {
  const draft = useExploreDraft(props);
  // Changing the exact file list invalidates both the preview and its statement.
  return <FileQuery key={JSON.stringify(props.picked)} {...props} draft={draft} />;
}

function FileQuery({ repo, picked, initial, setLimit, draft }: Props & { draft: ReturnType<typeof useExploreDraft> }) {
  const { tag, table, limit } = initial;
  const { filters, setFilters, sql, setSql, sqlMode, setSqlMode, gridView, onViewChange } = draft;
  const [columns, setColumns] = useState<{ name: string; type: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [result, setResult] = useState<Preview | null>(null);
  const revision = useRef(0);

  // Snapshot the request from the render that started the run. A rejection
  // or edits while DuckDB is busy must leave the previous link intact.
  const pageParams = new URLSearchParams(result?.params ?? draft.params);
  gridViewParams(gridView, pageParams);
  useUrlMirror(pageParams);
  // An empty SQL editor serializes like a filter-free view but cannot
  // represent the applied filter query or a valid bookmark.
  const blankSql = sqlMode && !sql.trim();
  const pending = blankSql || result?.params !== draft.params;
  const needsSchema = !sqlMode && !columns.length;

  async function preview(engine: Engine, current: () => boolean) {
    const query = statement(engine);
    const next = await engine.runExportableQuery(query);
    if (!current()) return;
    setResult({
      ...next, params: draft.params,
      source: sqlMode ? null : exploreSource(tag, table),
    });
    if (!sqlMode) setSql(query);
  }

  // DuckDB workers require absolute proxy URLs. Keep asset last so sourceFor
  // can infer the file format from the extension.
  function source(engine: Engine) {
    return engine.sourceFor(picked.map(asset =>
      `${window.location.origin}/api/platform/datasets/file?${new URLSearchParams({ repo, tag, asset })}`
    ));
  }

  function statement(engine: Engine) {
    return sqlMode ? sql : buildSql(source(engine), filters, limit);
  }

  async function withEngine(label: string, work: (engine: Engine, current: () => boolean) => Promise<void>) {
    const id = ++revision.current;
    const current = () => revision.current === id;
    setBusy(label);
    setQueryError(null);
    try {
      const engine = await import("@lib/platform/duckdb");
      if (current()) await work(engine, current);
    } catch (error) {
      if (current()) setQueryError(error instanceof Error ? error.message : String(error));
    } finally {
      if (current()) setBusy(null);
    }
  }

  function loadSchema() {
    return withEngine("Loading season…", async (engine, current) => {
      const from = source(engine);
      const described = await engine.runQuery(`DESCRIBE SELECT * FROM ${from}`, 1000);
      if (!current()) return;
      const name = described.columns.indexOf("column_name");
      const type = described.columns.indexOf("column_type");
      setColumns(described.rows.map(row => ({ name: row[name] ?? "", type: row[type] ?? "" })));
      await preview(engine, current);
    });
  }

  // Auto-preview once on mount. Shared and saved SQL always require Run.
  const startPreview = useEffectEvent(() => {
    if (picked.length && !sqlMode) void loadSchema();
  });
  useEffect(() => {
    // Defer until after the mount commits. A discarded Strict Mode mount
    // must not boot a worker or issue a second DESCRIBE.
    let active = true;
    queueMicrotask(() => { if (active) startPreview(); });
    const invalidate = () => { revision.current++; };
    return () => {
      active = false;
      invalidate();
    };
  }, []);

  function run() {
    return withEngine("Querying…", preview);
  }

  function saveBookmark() {
    const name = window.prompt("Name this query:");
    if (!name) return;
    return withEngine("Saving…", async engine => {
      // A submitted save outlives this file. Report failure through the
      // platform toaster even if the member has since changed selection.
      try {
        const res = await fetch("/api/platform/bookmarks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, tag, assets: picked, sql: statement(engine) }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Save failed");
      } catch (error) {
        toast.error(`Could not save “${name}”`, {
          description: error instanceof Error ? error.message : String(error),
        });
        return;
      }
      await mutate("/api/platform/bookmarks");
    });
  }

  function downloadCsv() {
    if (!result) return;
    try {
      const url = URL.createObjectURL(result.toCsv());
      try {
        const a = document.createElement("a");
        a.href = url;
        a.download = `${tag || "export"}.csv`;
        a.click();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      toast.error("CSV export failed", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (!picked.length) return null;
  return (
    <>
      <h2 className="mb-2 font-barlow text-lg font-semibold">3 · Query &amp; export</h2>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 font-inter text-sm">
            <input type="checkbox" checked={sqlMode} disabled={busy !== null} onChange={(e) => setSqlMode(e.target.checked)} />
            SQL mode
          </label>
          <label className="flex items-center gap-2 font-inter text-sm">
            Limit
            <input
              type="number"
              value={limit}
              min={1}
              max={1_000_000}
              onChange={(e) => setLimit(Math.min(1_000_000, Math.max(1, Math.trunc(Number(e.target.value) || 100))))}
              className="w-24 rounded-md border border-input bg-card px-2 py-1"
              disabled={sqlMode}
            />
          </label>
        </div>

        {sqlMode ? (
          <textarea
            aria-label="Explore SQL"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            rows={6}
            maxLength={10_000}
            spellCheck={false}
            className="w-full rounded-md border border-input bg-card p-3 font-mono text-xs"
          />
        ) : !needsSchema ? (
          <div className="space-y-2">
            {filters.map((f, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <select
                  value={f.column}
                  onChange={(e) =>
                    setFilters(filters.map((x, j) => (j === i ? { ...x, column: e.target.value } : x)))
                  }
                  className="max-w-full rounded-md border border-input bg-card px-2 py-1 font-mono text-xs"
                >
                  <option value="">column…</option>
                  {columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.type})
                    </option>
                  ))}
                </select>
                <select
                  value={f.op}
                  onChange={(e) =>
                    setFilters(filters.map((x, j) => (j === i ? { ...x, op: e.target.value } : x)))
                  }
                  className="rounded-md border border-input bg-card px-2 py-1 font-mono text-xs"
                >
                  {OPS.map((op) => (
                    <option key={op}>{op}</option>
                  ))}
                </select>
                <input
                  value={f.value}
                  onChange={(e) =>
                    setFilters(filters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))
                  }
                  placeholder={f.op === "one of" ? "BUF, KC" : "value"}
                  maxLength={maxValueLength(SUFFIX_BY_SQL_OP[f.op] ?? "")}
                  className="w-44 rounded-md border border-input bg-card px-2 py-1 font-mono text-xs"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Remove filter"
                  onClick={() => setFilters(filters.filter((_, j) => j !== i))}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilters([...filters, { column: "", op: "=", value: "" }])}
            >
              <Plus className="mr-1 h-3 w-3" /> Add filter
            </Button>
          </div>
        ) : null}

        {result && pending ? (
          <p role="status" className="font-inter text-sm text-muted-foreground">
            Unapplied edits. The link and CSV still use the last successful query. Run to update them.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button onClick={needsSchema ? loadSchema : run} disabled={blankSql || busy !== null}>
            <Play className="mr-1 h-4 w-4" /> {busy ?? (needsSchema ? "Load schema" : "Run")}
          </Button>
          <Button variant="outline" onClick={downloadCsv} disabled={!result || busy !== null}>
            <Download className="mr-1 h-4 w-4" /> Download CSV
          </Button>
          <Button variant="ghost" onClick={saveBookmark} disabled={needsSchema || blankSql || busy !== null}>
            <Bookmark className="mr-1 h-4 w-4" /> {pending ? "Save draft" : "Save query"}
          </Button>
        </div>
      </div>

      {queryError ? (
        <div role="alert" className="mt-4 break-all rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 font-mono text-xs text-destructive">
          {queryError}
        </div>
      ) : null}

      {result ? (
        <div className="mt-6">
          <p className="mb-2 font-inter text-sm text-muted-foreground">
            {result.rowCount.toLocaleString("en-US")} row{result.rowCount === 1 ? "" : "s"}
            {result.rowCount > result.rows.length
              ? ` (showing first ${result.rows.length})`
              : ""}
          </p>
          <ResultsGrid
            columns={result.columns}
            rows={result.rows}
            types={Object.fromEntries(columns.map((c) => [c.name, c.type]))}
            initialView={gridView}
            onViewChange={onViewChange}
            // a SQL result is any shape: only the file's own rows carry its leaderboard's gate
            source={result.source}
          />
        </div>
      ) : null}
    </>
  );
}
