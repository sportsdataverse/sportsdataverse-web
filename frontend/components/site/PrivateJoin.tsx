"use client";
import { useEffect, useRef, useState } from "react";
import { checkUpload, joinPrivate, normalizeUpload } from "@lib/privateJoin";
import type { Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";
import { Button } from "@components/ui/button";

async function readLocal(file: File) {
  const ext = checkUpload(file);
  const db = await (await import("@lib/platform/duckdb")).initDb();
  try {
    const name = "local." + ext;
    await db.registerFileBuffer(name, new Uint8Array(await file.arrayBuffer()));
    const conn = await db.connect();
    try {
      await conn.query("SET memory_limit='64MB'");
      const input =
        ext === "csv"
          ? "read_csv('local.csv',header=true,all_varchar=true)"
          : "read_parquet('local.parquet')";
      const data = await conn.query("SELECT * FROM " + input + " LIMIT 2001");
      return normalizeUpload(data.toArray().map((r) => r.toJSON()));
    } finally {
      await conn.close();
    }
  } finally {
    await db.terminate();
  }
}

export default function PrivateJoin({ rows }: { rows: Row[] }) {
  const version = useRef({ currentRead: 0 });
  const [upload, show] = useState<Row[]>([]);
  const [column, setColumn] = useState("");
  const [foreign, setForeign] = useState("");
  const [alias, setAlias] = useState("");
  const [status, report] = useState("");
  function clear() {
    version.current.currentRead++;
    show([]);
    setColumn("");
    setAlias("");
    setForeign("");
    report("");
  }
  useEffect(() => {
    const lifetime = version.current;
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      lifetime.currentRead++;
    };
  }, []);
  async function load(file: File) {
    clear();
    const attempt = version.current.currentRead;
    report("Reading in this browser…");
    try {
      const data = await readLocal(file);
      if (version.current.currentRead === attempt) {
        show(data);
        report("");
      }
    } catch {
      if (version.current.currentRead === attempt)
        report(
          "Unable to import. Check the format, field types and size limits.",
        );
    }
  }
  const keys = (
    list: Row[],
    value: string,
    set: (s: string) => void,
    label: string,
  ) => (
    <label className="grid gap-1">
      {label}
      <select
        value={value}
        onChange={(e) => set(e.target.value)}
        className="rounded border bg-background p-2"
      >
        <option value="">Choose column</option>
        {Object.keys(list[0]).map((k) => (
          <option key={k} value={k}>
            {k} · {typeof list[0][k]}
          </option>
        ))}
      </select>
    </label>
  );
  const result =
    upload.length && column && foreign
      ? joinPrivate(rows, upload, column, foreign, alias)
      : null;
  return (
    <details className="space-y-3 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Join private data
      </summary>
      <p className="text-sm">
        Use CSV or Parquet up to 2 MiB, 40 fields and 2,000 rows. CSV values
        stay as text to preserve identifiers. Files stay in browser memory for
        this result. Delete or leave to clear the joined rows.
      </p>
      <input
        aria-label="Private data file"
        type="file"
        accept=".csv,.parquet"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }}
      />
      <Button variant="outline" onClick={clear}>
        Delete private data
      </Button>
      <p role="status">{status}</p>
      {upload.length > 0 && (
        <>
          <p>Preview · first five rows of {upload.length}</p>
          <ResultTable rows={upload.slice(0, 5)} />
          <div className="grid gap-3 md:grid-cols-3">
            {keys(rows, column, setColumn, "Workspace ID")}
            {keys(rows, alias, setAlias, "Optional alias")}
            {keys(upload, foreign, setForeign, "Imported ID")}
          </div>
          {result && (
            <>
              <p>
                {result.matches.length} joined · {result.rejected.length}{" "}
                rejected
              </p>
              <ResultTable rows={result.matches} />
              {result.rejected.length > 0 && (
                <>
                  <h4>Rejected rows</h4>
                  <ResultTable rows={result.rejected} />
                </>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
