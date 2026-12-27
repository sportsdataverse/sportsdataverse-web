"use client";

import DataTable from "@components/DataTable";
import { pageviewSpec, referrerSpec, actionSpec } from "@lib/reportTables";
import { useAdmin } from "../AdminOverviewClient";

type Site = {
  pageviews: { path: string; n: number; uniques: number }[];
  referrers: { referrer: string; n: number }[];
  vitals: { name: string; p75: number }[];
  actions: { name: string; n: number }[];
};

function formatVital(name: string, p75: number): string {
  return name.toUpperCase() === "CLS" ? p75.toFixed(3) : `${Math.round(p75)} ms`;
}

export default function SiteClient() {
  const { data, error } = useAdmin<Site>("site");

  return (
    <div className="space-y-6">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold tracking-tight">Site</h1>
      </div>
      {error ? (
        <p className="text-sm text-muted-foreground">Couldn&apos;t load site stats.</p>
      ) : !data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-2 font-barlow text-lg font-semibold">Web vitals</h3>
            <div className="flex flex-wrap gap-6">
              {data.vitals.map((v) => (
                <div key={v.name}>
                  <p className="font-inter text-xs uppercase tracking-wide text-muted-foreground">
                    {v.name}
                  </p>
                  <p className="font-display text-lg font-bold">{formatVital(v.name, v.p75)}</p>
                </div>
              ))}
              {data.vitals.length === 0 ? (
                <p className="text-sm text-muted-foreground">No vitals recorded.</p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="mb-2 font-barlow text-lg font-semibold">Pageviews</h3>
              <DataTable label="Pageviews" rows={data.pageviews} spec={pageviewSpec} empty="No pageviews." />
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="mb-2 font-barlow text-lg font-semibold">API Referrers</h3>
              <p className="mb-2 font-inter text-xs text-muted-foreground">
                Sourced from API request referrers, not client pageview referrers.
              </p>
              <DataTable label="API Referrers" rows={data.referrers.map(r => ({ ...r, referrer: r.referrer || "–" }))}
                spec={referrerSpec} empty="No referrers." />
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-2 font-barlow text-lg font-semibold">Actions</h3>
            <DataTable label="Actions" rows={data.actions} spec={actionSpec} empty="No actions." />
          </div>
        </>
      )}
    </div>
  );
}
