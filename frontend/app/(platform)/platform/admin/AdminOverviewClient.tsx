"use client";

import DataTable from "@components/DataTable";
import { endpointSpec, latencySpec, trafficSpec } from "@lib/reportTables";
import useSWR from "swr";

const fetcher = (u: string) =>
  fetch(u).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  });

/** Shared fetch hook for every /platform/admin page — server-proxied,
 *  admin-gated `/api/platform/admin/{name}` endpoints, refreshed every 30s.
 *  A params change keeps the previous result on screen until the new one
 *  arrives, so a filter change doesn't unmount the page (and collapse every
 *  open panel) behind a "Loading…"; `isLoading` still reports the new key. */
export function useAdmin<T>(name: string, params = "") {
  return useSWR<T>(`/api/platform/admin/${name}${params}`, fetcher, {
    refreshInterval: 30_000,
    keepPreviousData: true,
  });
}

type Summary = {
  requests: { bucket: string; n: number; errors: number }[];
  top_endpoints: { route_pattern: string; n: number }[];
  latency: { route_pattern: string; p50: number; p95: number; p99: number }[];
  active_keys: number;
};

function Stat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="font-inter text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tracking-tight">{value}</p>
    </div>
  );
}

function TopEndpoints({ rows }: { rows: Summary["top_endpoints"] }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="mb-2 font-barlow text-lg font-semibold">Top endpoints</h3>
      <DataTable label="Top endpoints" rows={rows} spec={endpointSpec} />
    </div>
  );
}

function LatencyTable({ rows }: { rows: Summary["latency"] }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="mb-2 font-barlow text-lg font-semibold">Latency by route</h3>
      <DataTable label="Latency by route" rows={rows} spec={latencySpec} />
    </div>
  );
}

export default function AdminOverviewClient() {
  const { data, error } = useAdmin<Summary>("summary", "?hours=24");
  if (error)
    return (
      <p className="text-sm text-muted-foreground">
        Couldn&apos;t load summary — is the admin key configured?
      </p>
    );
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const errTotal = data.requests.reduce((s, b) => s + b.errors, 0);
  const reqTotal = data.requests.reduce((s, b) => s + b.n, 0);
  return (
    <div className="space-y-6">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold tracking-tight">Admin</h1>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat
          label="Requests (24h)"
          value={reqTotal.toLocaleString()}
        />
        <Stat
          label="Error rate"
          value={reqTotal ? `${((100 * errTotal) / reqTotal).toFixed(2)}%` : "–"}
        />
        <Stat label="Active keys" value={String(data.active_keys)} />
        <Stat
          label="Slowest p99"
          value={data.latency[0] ? `${Math.round(data.latency[0].p99)} ms` : "–"}
        />
      </div>
      {data.requests.length > 1 && (
        <DataTable label="Traffic over the last 24 hours" spec={trafficSpec} rows={[
          { name: "Requests", total: reqTotal, series: data.requests.map(b => b.n) },
          { name: "Errors", total: errTotal, series: data.requests.map(b => b.errors) },
        ]} />
      )}
      <TopEndpoints rows={data.top_endpoints} />
      <LatencyTable rows={data.latency} />
    </div>
  );
}
