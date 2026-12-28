"use client";
import { changeProjects } from "./SavedProjects";
import type { Saved } from "@lib/projects";
import type { Schedule } from "@lib/privateReports";
import { useState } from "react";
import {
  blocker,
  forecast,
  constraints,
  services,
  preview,
  queryService,
  type Readiness,
  type Service,
  type Traffic,
} from "@lib/planFit";
import type { DisplayPlan } from "@lib/planCatalog";
const labels = {
  games: "Concurrent games",
  days: "Active days per month",
  minutes: "Minutes per day",
  refreshes: "Refreshes per minute",
  pages: "Pages per refresh",
};
const initial = { games: 4, days: 12, minutes: 120, refreshes: 1, pages: 1 };
const field = "min-h-11 rounded-md border bg-background px-3 text-base";
export default function PlanFit({
  plans,
  ready,
}: {
  plans: DisplayPlan[];
  ready: Readiness;
}) {
  const [traffic, set] = useState<Traffic>(initial);
  const [service, choose] = useState<Service>("history");
  const load = forecast(traffic);
  return (
    <details className="my-6 rounded-xl border bg-card p-5">
      <summary className="cursor-pointer py-3 text-lg font-semibold">
        Estimate game-day usage
      </summary>
      <p className="mb-4">
        Assume every game refreshes throughout the same window, with one API
        call per page. Compare the busiest minute and a full month. Stream
        messages are excluded.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1">
          Access
          <select
            className={field}
            value={service}
            onChange={(e) => choose(e.target.value as Service)}
          >
            {(
              [
                "history",
                "game_reports",
                "transfer_portal",
                "player_projections",
                "graphql",
                "live",
              ] as const
            ).map((s) => (
              <option key={s} value={s}>
                {services[s]}
              </option>
            ))}
          </select>
        </label>
        {(Object.keys(labels) as (keyof Traffic)[]).map((k) => (
          <label key={k} className="grid gap-1">
            {labels[k]}
            <input
              className={field}
              type="number"
              inputMode="numeric"
              min={1}
              max={k === "days" ? 31 : k === "minutes" ? 1440 : undefined}
              value={traffic[k] || ""}
              onChange={(e) => set({ ...traffic, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      {!load ? (
        <p role="alert">
          Enter positive whole numbers, up to 31 days and 1,440 minutes per day.
          Reduce very large inputs.
        </p>
      ) : (
        <>
          <p className="py-4 font-semibold tabular-nums" aria-live="polite">
            {load.peak.toLocaleString("en-US")}{" "}
            {load.peak === 1 ? "call" : "calls"} per minute ·{" "}
            {load.month.toLocaleString("en-US")} per month
          </p>
          <ul>
            {plans
              .filter((t) => t.name !== "academic")
              .map((t) => (
                <li
                  key={t.name}
                  className="flex flex-wrap justify-between gap-2 border-t py-3"
                >
                  <strong>
                    {t.label} · {t.priceFrom ? "from " : ""}${t.priceUsd}/month
                  </strong>
                  {constraints(t, service, load, ready)}
                </li>
              ))}
          </ul>
          <p>
            Before tax. Verify your dataset and contract limits separately.
            Academic eligibility is checked at signup.
          </p>
        </>
      )}
    </details>
  );
}
export function PlanPreview({
  plans,
  ready,
  current,
}: {
  plans: DisplayPlan[];
  ready: Readiness;
  current: string;
}) {
  const [target, set] = useState("free");
  const [rows, size] = useState(250);
  const [items, show] = useState<Saved[]>([]);
  const [jobs, schedule] = useState<Schedule[] | null>(null);
  const [busy, wait] = useState(false);
  const [status, say] = useState("");
  async function load() {
    wait(true);
    show([]);
    schedule(null);
    say("");
    try {
      const saved = await changeProjects({ action: "list" });
      show(saved.items);
      say(
        saved.items.length
          ? "Schedules unavailable."
          : "No private queries saved.",
      );
      if (!saved.items.length) return;
      const res = await fetch("/api/account/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list" }),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.jobs)) {
          schedule(data.jobs);
          say("");
        }
      }
    } catch {
      say("Some saved work could not be verified. Try again.");
    } finally {
      wait(false);
    }
  }
  const plan = plans.find((t) => t.name === target);
  return (
    <details className="rounded-xl border bg-card p-5">
      <summary className="cursor-pointer py-3 font-semibold">
        Preview a plan change
      </summary>
      <p>
        Compare access when your plan changes. This preview does not run jobs or
        change billing. Dataset grants and storage limits need separate
        verification.
      </p>
      <div className="my-4 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1">
          Target plan
          <select
            className={field}
            value={target}
            onChange={(e) => set(e.target.value)}
          >
            {plans
              .filter((t) => t.name !== "academic" || t.name === current)
              .map((t) => (
                <option key={t.name} value={t.name}>
                  {t.label}
                  {current === t.name ? " (current)" : ""}
                </option>
              ))}
          </select>
        </label>
        <label className="grid gap-1">
          Rows per historical request
          <input
            className={field}
            type="number"
            min="1"
            value={rows || ""}
            onChange={(e) => size(Number(e.target.value))}
          />
        </label>
      </div>
      {plan && Number.isSafeInteger(rows) && rows > 0 ? (
        <ul aria-live="polite">
          {(Object.keys(services) as Service[]).map((s) => (
            <li
              key={s}
              className="flex flex-wrap justify-between gap-2 border-t py-3"
            >
              <strong>{services[s]}</strong>
              {preview(plan, s, s === "history" ? rows : 1, ready)}
            </li>
          ))}
        </ul>
      ) : (
        <p role="alert">Choose a plan and enter a positive whole row count.</p>
      )}
      <button
        type="button"
        className="my-2 min-h-11 underline"
        disabled={busy}
        onClick={load}
      >
        {busy ? "Checking…" : "Check my private queries and schedules"}
      </button>
      <p role="status">{status}</p>
      {plan &&
        items.map((item) => {
          const job = jobs?.find((j) => j.query_id === item.id);
          const service = queryService(item.query.table);
          const result = preview(plan, service, item.query.limit, ready);
          return (
            <p key={item.id} className="break-words py-2">
              {item.project} / {item.name} · {result}
              {job &&
                " · Schedule (" +
                  job.status +
                  "): " +
                  (!ready.schedules ||
                  blocker(plan, "export", ready) ||
                  blocker(plan, service, ready)
                    ? "check access before resuming"
                    : "verify schedule limits before resuming")}
            </p>
          );
        })}
    </details>
  );
}
