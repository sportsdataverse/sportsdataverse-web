"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { CELL, LoadError, Note, Pager, SELECT, TABLE, THEAD, accountHref, fetcher } from "../shared";

type Info = { name: string; title: string; description: string };
type Result = { set_up: boolean; columns: string[]; rows: unknown[][] };

const PAGE = 100;
const CSV_ROWS = 1000; // the most sdv-db gives in one answer
// the API takes 1 to 90: the logs most queries read keep 90 days
const DAYS = [1, 7, 30, 90];

/** A cell as text: a JSON value (a query's filters) as JSON, not "[object Object]". */
const cell = (v: unknown) => (typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? ""));

/**
 * Staff: the named queries sdv-db keeps (`GET /v1/admin/queries`), one at a time as a table
 * and as a CSV file. The list is fixed in sdv-db; nothing typed here reaches the database
 * but a name from that list, a window in days and a page.
 */
export default function QueriesClient() {
  const [picked, setPicked] = useState("");
  const [days, setDays] = useState(30);
  const [offset, setOffset] = useState(0);
  const list = useSWR<{ queries: Info[] }>("/api/platform/staff/queries", fetcher);
  const queries = list.data?.queries ?? [];
  const query = queries.find((q) => q.name === picked) ?? queries[0];
  const params = new URLSearchParams({ name: query?.name ?? "", days: String(days) });
  const { data, error } = useSWR<Result>(
    query ? `/api/platform/staff/queries?${params}&limit=${PAGE}&offset=${offset}` : null,
    fetcher,
    // each run holds a database statement for up to 10 s: run on request, never again on its own
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }
  );
  const rows = data?.rows ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Queries</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A fixed list of read-only questions about customers, usage, errors and ingest. Each runs
          against the Data API&apos;s database with a time limit; the window applies to the ones
          that count over time.
        </p>
      </div>
      {list.error ? (
        <LoadError error={list.error} what="the list of queries" />
      ) : !query ? (
        <Note>{list.data ? "No queries." : "Loading…"}</Note>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={query.name}
              onChange={(e) => {
                setPicked(e.target.value);
                setOffset(0);
              }}
              aria-label="Query"
              className={`${SELECT} max-w-full`}
            >
              {queries.map((q) => (
                <option key={q.name} value={q.name}>
                  {q.title}
                </option>
              ))}
            </select>
            <select
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setOffset(0);
              }}
              aria-label="Window"
              className={SELECT}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d === 1 ? "Last day" : `Last ${d} days`}
                </option>
              ))}
            </select>
            {data?.set_up ? (
              // no `download`: the route names the file, and an error opens as text instead of saving
              <a
                href={`/api/platform/staff/queries?${params}&limit=${CSV_ROWS}&format=csv`}
                className="text-sm underline underline-offset-2"
              >
                Download CSV (first {CSV_ROWS.toLocaleString()} rows)
              </a>
            ) : null}
          </div>
          <Note>{query.description}</Note>
          {error ? (
            <LoadError error={error} what={query.title} />
          ) : !data ? (
            <Note>Loading…</Note>
          ) : !data.set_up ? (
            <Note>Not set up on the Data API yet: its read-only role cannot read what this query needs.</Note>
          ) : rows.length === 0 ? (
            <Note>{offset ? "No more rows." : "No rows."}</Note>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className={TABLE}>
                <thead className={THEAD}>
                  <tr>
                    {data.columns.map((c) => (
                      <th key={c} className={`${CELL} whitespace-nowrap`}>
                        {c.replaceAll("_", " ")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t border-border align-top">
                      {r.map((v, j) => (
                        <td
                          key={j}
                          className={`${CELL} max-w-md truncate font-mono text-xs`}
                          title={cell(v)}
                        >
                          {data.columns[j] === "owner" && typeof v === "string" && v ? (
                            <Link href={accountHref(v)} className="underline-offset-2 hover:underline">
                              {v}
                            </Link>
                          ) : (
                            cell(v)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager
            labels={["Previous", "Next"]}
            back={offset ? () => setOffset(Math.max(0, offset - PAGE)) : undefined}
            on={data?.set_up && rows.length === PAGE ? () => setOffset(offset + PAGE) : undefined}
          />
        </>
      )}
    </div>
  );
}
