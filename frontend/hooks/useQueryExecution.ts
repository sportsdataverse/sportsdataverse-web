import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { QueryResult as SqlResult } from "@lib/platform/duckdb";

interface QueryResult {
  params: string;
  schema_name: string;
  table: string;
  count: number;
  data: Record<string, unknown>[];
}

// Every API submission or table change supersedes earlier API and SQL work.
export default function useQueryExecution() {
  const [result, setResult] = useState<QueryResult | null>(null);
  const [running, setRunning] = useState(false);
  /** The latest run's id: a response from an earlier run, or from before a schema/table switch, is dropped. */
  const runId = useRef(0);
  const [sqlBusy, setSqlBusy] = useState(false);
  const [sqlResult, setSqlResult] = useState<SqlResult | null>(null);
  const sqlInFlight = useRef(false);

  useEffect(() => () => { runId.current++; }, []);

  function reset() {
    runId.current++;
    setRunning(false);
    setResult(null);
    setSqlResult(null);
  }

  async function run(schema: string, table: string, params: URLSearchParams) {
    if (!schema || !table) return;
    // the names this run asked for: the response carries none, and the builder may move on before it lands
    const asked = { id: ++runId.current, schema, table, params: params.toString() };
    setRunning(true);
    try {
      const res = await fetch(`/api/platform/query/run?${asked.params}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.detail ?? body?.message ?? `HTTP ${res.status}`);
      }
      const body = (await res.json()) as Pick<QueryResult, "data" | "count">;
      if (asked.id !== runId.current) return;
      // Preserve the active SQL view until replacement API rows arrive.
      setSqlResult(null);
      setResult({ ...body, params: asked.params, schema_name: asked.schema, table: asked.table });
    } catch (err) {
      if (asked.id !== runId.current) return;
      toast.error("Query failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (asked.id === runId.current) setRunning(false);
    }
  }

  async function runSql(sql: string) {
    // Both Ctrl+Enter and the button use this synchronous lock. A stale run
    // keeps the lock until DuckDB has released its file, even after a reset.
    if (!result?.data?.length || running || sqlInFlight.current) return;
    const revision = runId.current;
    sqlInFlight.current = true;
    setSqlBusy(true);
    try {
      const { queryOverRows } = await import("@lib/platform/duckdb");
      const output = await queryOverRows(result.data, sql);
      if (revision === runId.current) setSqlResult(output);
    } catch (err) {
      if (revision !== runId.current) return;
      toast.error("SQL failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      sqlInFlight.current = false;
      setSqlBusy(false);
    }
  }

  function showRaw() {
    if (!sqlInFlight.current) setSqlResult(null);
  }

  return { result, running, sqlResult, sqlBusy, run, runSql, reset, showRaw };
}
