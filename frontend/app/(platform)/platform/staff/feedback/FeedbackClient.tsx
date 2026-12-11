"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { timeAgo } from "@components/platform/widgets";
import { feedbackPage } from "@lib/staff";
import { LoadError, Note, Pager, SELECT, accountHref, fetcher, send } from "../shared";

type Entry = {
  id: number | string;
  created_at: string;
  status: string;
  page: string | null;
  // Data API customers
  owner?: string;
  tier?: string;
  category?: string;
  message?: string;
  // the Game on Paper mirror
  kind?: string;
  title?: string;
  text?: string;
  sender?: string;
};

const SOURCES = {
  customer: { label: "Data API customers", statuses: ["new", "triaged", "in-progress", "resolved", "wont-do"] },
  gop: { label: "Game on Paper", statuses: ["new", "triaged", "in-progress", "shipped", "wont-do"] },
};

const PAGE = 100;

/** Staff: feedback from Data API customers (sdv-db `/v1/admin/feedback`, status editable)
 *  and the read-only mirror of Game on Paper's (`/v1/admin/gop-feedback`). */
export default function FeedbackClient() {
  const [source, setSource] = useState<keyof typeof SOURCES>("customer");
  const [status, setStatus] = useState("");
  const [before, setBefore] = useState<number[]>([]); // one entry per page turned; customers: its cursor
  const gop = source === "gop";
  const params = new URLSearchParams({ source });
  if (status) params.set("status", status);
  if (!gop) params.set("limit", String(PAGE));
  if (!gop && before.length) params.set("before_id", String(before[before.length - 1]));
  const { data, error, mutate } = useSWR<{ entries: Entry[]; next_before_id?: number | null }>(
    `/api/platform/staff/feedback?${params}`,
    fetcher
  );
  const { entries, older } = feedbackPage(data?.entries ?? [], before.length, gop, data?.next_before_id, PAGE);

  async function move(id: number | string, to: string) {
    try {
      await send("/api/platform/staff/feedback", "PATCH", { id, status: to });
      void mutate();
    } catch (err) {
      toast.error("Status change failed", { description: err instanceof Error ? err.message : String(err) });
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Feedback</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          What customers sent from the site, newest first. Game on Paper&apos;s is a read-only copy:
          it is worked in Game on Paper&apos;s own admin.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value as keyof typeof SOURCES);
            setStatus("");
            setBefore([]);
          }}
          aria-label="Feedback source"
          className={SELECT}
        >
          {Object.entries(SOURCES).map(([value, s]) => (
            <option key={value} value={value}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setBefore([]);
          }}
          aria-label="Filter by status"
          className={SELECT}
        >
          <option value="">Every status</option>
          {SOURCES[source].statuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <LoadError error={error} what="feedback" />
      ) : !data ? (
        <Note>Loading…</Note>
      ) : entries.length === 0 ? (
        <Note>Nothing here.</Note>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {entries.map((e) => (
            <li key={e.id} className="space-y-1 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="font-medium uppercase text-foreground">{e.category ?? e.kind}</span>
                {e.owner ? (
                  <Link href={accountHref(e.owner)} className="break-all font-mono underline-offset-2 hover:underline">
                    {e.owner}
                  </Link>
                ) : (
                  <span>{e.sender}</span>
                )}
                {e.tier ? <span>{e.tier}</span> : null}
                <span title={e.created_at}>{timeAgo(e.created_at)}</span>
                {source === "customer" ? (
                  <select
                    value={e.status}
                    onChange={(ev) => void move(e.id, ev.target.value)}
                    aria-label={`Status of feedback ${e.id}`}
                    className={`${SELECT} h-7 text-xs`}
                  >
                    {SOURCES.customer.statuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>{e.status}</span>
                )}
              </div>
              {e.title ? <p className="font-medium">{e.title}</p> : null}
              <p className="whitespace-pre-wrap break-words">{e.message ?? e.text}</p>
              {e.page ? <p className="break-all font-mono text-xs text-muted-foreground">{e.page}</p> : null}
            </li>
          ))}
        </ul>
      )}
      <Pager
        back={before.length ? () => setBefore(before.slice(0, -1)) : undefined}
        on={older === null ? undefined : () => setBefore([...before, older])}
      />
    </div>
  );
}
