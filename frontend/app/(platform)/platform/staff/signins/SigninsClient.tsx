"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { timeAgo } from "@components/platform/widgets";
import { CELL, LoadError, Note, Pager, SELECT, TABLE, THEAD, accountHref, fetcher } from "../shared";

export type Signin = {
  id: number;
  ts: string;
  owner: string | null;
  method: string;
  ok: boolean;
  reason: string | null;
  ip: string | null;
};

const METHODS = { github: "GitHub", google: "Google", email_link: "Email link", password: "Password" };

export function SigninRows({ rows }: { rows: Signin[] }) {
  if (rows.length === 0) return <Note>No sign-ins recorded.</Note>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className={TABLE}>
        <thead className={THEAD}>
          <tr>
            <th className={CELL}>When</th>
            <th className={CELL}>Who</th>
            <th className={CELL}>How</th>
            <th className={CELL}>Result</th>
            <th className={CELL}>Network</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border align-top">
              <td className={`${CELL} whitespace-nowrap text-xs text-muted-foreground`} title={r.ts}>
                {timeAgo(r.ts)}
              </td>
              <td className={`${CELL} min-w-40 break-all font-mono text-xs`}>
                {r.owner ? (
                  <Link href={accountHref(r.owner)} className="underline-offset-2 hover:underline">
                    {r.owner}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">nobody named</span>
                )}
              </td>
              <td className={`${CELL} whitespace-nowrap`}>{METHODS[r.method as keyof typeof METHODS] ?? r.method}</td>
              <td className={`${CELL} whitespace-nowrap`}>
                {r.ok ? "signed in" : <span className="text-destructive">failed{r.reason ? `: ${r.reason}` : ""}</span>}
              </td>
              <td className={`${CELL} font-mono text-xs text-muted-foreground`}>{r.ip}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Staff: the sign-in log (sdv-db `GET /v1/admin/signins`), newest first, 100 at a time. */
export default function SigninsClient() {
  const [method, setMethod] = useState("");
  const [ok, setOk] = useState("");
  const [before, setBefore] = useState<number[]>([]); // the page cursors walked so far

  const params = new URLSearchParams({ limit: "100" });
  if (method) params.set("method", method);
  if (ok) params.set("ok", ok);
  if (before.length) params.set("before_id", String(before[before.length - 1]));
  const { data, error } = useSWR<{ set_up: boolean; rows: Signin[] }>(
    `/api/platform/staff/signins?${params}`,
    fetcher,
    { keepPreviousData: true }
  );
  const rows = data?.rows ?? [];
  const filter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setBefore([]);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Sign-ins</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign-in attempts on the site: who, how, and the network it came from (never the full
          address). A GitHub sign-in that fails is not reported, and the same attempt repeated
          within a minute is one row. An owner&apos;s name opens its page.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select value={method} onChange={filter(setMethod)} aria-label="Filter by method" className={SELECT}>
          <option value="">All methods</option>
          {Object.entries(METHODS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={ok} onChange={filter(setOk)} aria-label="Filter by result" className={SELECT}>
          <option value="">Signed in and failed</option>
          <option value="true">Signed in</option>
          <option value="false">Failed</option>
        </select>
      </div>
      {error ? (
        <LoadError error={error} what="the sign-in log" />
      ) : !data ? (
        <Note>Loading…</Note>
      ) : !data.set_up ? (
        <Note>The sign-in log is not set up on the Data API yet (its table has not been created).</Note>
      ) : (
        <>
          <SigninRows rows={rows} />
          <Pager
            back={before.length ? () => setBefore(before.slice(0, -1)) : undefined}
            // not while the last turn is still loading (the old page's rows are kept on screen)
            on={
              rows.length === 100 && rows[rows.length - 1].id !== before[before.length - 1]
                ? () => setBefore([...before, rows[rows.length - 1].id])
                : undefined
            }
          />
        </>
      )}
    </div>
  );
}
