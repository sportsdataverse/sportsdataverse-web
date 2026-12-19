"use client";

import { Fragment, memo, useImperativeHandle, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@lib/utils";
import { basisLabel } from "@lib/platform/gridState";
import { transposePinned } from "@lib/platform/gridCompare";
import { type Rebased } from "@lib/platform/gridRegistry";
import { asPercentile, pctTint, type PctSource } from "@lib/platform/scales";
import { formatCell, MAX_PINS } from "@lib/platform/viewState";

/** What heads a row in the tray and the rail: its label, else the id its pin is kept by
 *  (never an id that repeats); null when it has neither, and "Row N" stands alone. */
export const rowName = (cells: (string | null)[], label: number, id: number) => cells[label] ?? cells[id] ?? null;

/** 38 → "38th". */
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** The site's tables collapse borders, which the table paints: a sticky cell's own right border
 *  scrolls away under it. A shadow is the cell's own, so it stays at the edge. */
const STICKY_EDGE = "shadow-[inset_-1px_0_0_var(--color-border)]";

/**
 * The pinned rows side by side: a metric per row, a pinned row per column, in
 * pin order. A plain table (not role=grid), so the site's table rules draw it.
 * A metric with a producer percentile is shaded by it, as the grid's pct mode.
 */
export function PinTray({
  columns,
  rows,
  shown,
  basis,
  pinned,
  pcts,
  colOrder,
  heads,
  nameOf,
  whoOf,
  onUnpin,
}: {
  columns: string[];
  /** The rows as displayed (rebased on `basis`). */
  rows: (string | null)[][];
  shown: Rebased;
  basis: string | null;
  pinned: number[];
  pcts: Map<number, PctSource>;
  /** The grid's column order (dragged), which the metrics follow. */
  colOrder: number[];
  /** The label and pin-id columns: they head the tray, so they aren't metric rows. */
  heads: [number, number];
  nameOf: (orig: number) => string;
  whoOf: (orig: number) => string;
  onUnpin: (orig: number) => void;
}) {
  const place = new Map(colOrder.map((ci, i) => [columns[ci], i]));
  // a column a preset hides keeps its row, after the displayed ones
  const metrics = transposePinned(columns, rows, pinned, heads).sort(
    (a, b) => (place.get(a.metric) ?? Number.MAX_SAFE_INTEGER) - (place.get(b.metric) ?? Number.MAX_SAFE_INTEGER)
  );
  const named = (orig: number) => rowName(rows[orig], heads[0], heads[1]) != null;
  return (
    <section aria-label="Pinned rows" className="mt-3 min-w-0">
      <h3 className="mb-1.5 font-display text-sm font-bold uppercase text-muted-foreground">
        Pinned {pinned.length} of {MAX_PINS}
        {basis ? <span className="font-normal normal-case"> · {basisLabel(basis)}</span> : null}
      </h3>
      {/* relative: the sr-only percentile text is absolute, and would escape the clip to widen the page */}
      <div className="scrollbar-visible relative max-h-[32rem] max-w-full overflow-auto rounded-lg">
        <table className="w-max min-w-full text-xs">
          <thead>
            <tr>
              <th scope="col" className={cn("sticky left-0 top-0 z-20 bg-muted font-mono uppercase text-muted-foreground", STICKY_EDGE)}>
                metric
              </th>
              {pinned.map((orig) => (
                <th key={orig} scope="col" className="sticky top-0 z-10 whitespace-nowrap bg-muted text-right">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-display text-[13px]">{nameOf(orig)}</span>
                    {named(orig) ? (
                      <span className="font-mono text-[10px] font-normal text-muted-foreground">#{orig + 1}</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onUnpin(orig)}
                      aria-label={`Unpin ${whoOf(orig)}`}
                      className="rounded-sm text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map(({ metric, values }) => {
              const blank = shown.blanked.has(metric);
              // a rebased metric has no percentile: its X_pct is the native basis's
              const src = blank || shown.sourced.has(metric) ? undefined : pcts.get(columns.indexOf(metric));
              return (
                <tr key={metric}>
                  {/* the site rule pads and borders td only */}
                  <th scope="row" className={cn("sticky left-0 z-10 border border-border bg-card p-2 text-left font-mono font-normal text-muted-foreground", STICKY_EDGE)}>
                    {metric}
                  </th>
                  {values.map((v, j) => {
                    const pct = src ? rows[pinned[j]][src.col] : null;
                    const p = pct == null || pct === "" ? null : asPercentile(Number(pct), src!.scale);
                    return (
                      <td
                        key={pinned[j]}
                        style={src ? { backgroundColor: pctTint(pct, src.scale) } : undefined}
                        className="max-w-48 truncate whitespace-nowrap text-right font-display text-[13px] tabular-nums"
                        title={blank ? `no ${basisLabel(basis!)} variant` : p != null ? `${v ?? "∅"} · ${ordinal(p)} percentile` : (v ?? "")}
                      >
                        {blank ? "—" : (formatCell(v) ?? "∅")}
                        {p != null ? <span className="sr-only">, {ordinal(p)} percentile</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * The hovered (or focused) row in full, beside the grid from `xl`: every value,
 * and each producer percentile as a bar diverging from the 50th (left toward
 * `neg`, right toward `pos`) with its number. Its own state, so a hover
 * re-renders this, not the grid. It keeps the last row when the pointer leaves.
 */
export const HoverRail = memo(function HoverRail({
  ref,
  columns,
  colOrder,
  rows,
  result,
  shown,
  pcts,
  label,
  id,
}: {
  ref: React.Ref<(orig: number | null) => void>;
  columns: string[];
  colOrder: number[];
  /** The rows as displayed (rebased), and the result they came from: a basis switch keeps the row. */
  rows: (string | null)[][];
  result: (string | null)[][];
  shown: Rebased;
  pcts: Map<number, PctSource>;
  label: number;
  id: number;
}) {
  const [orig, setOrig] = useState<number | null>(null);
  const aside = useRef<HTMLElement>(null);
  // below xl the rail is display:none (no offsetParent): a hover there re-renders nothing
  useImperativeHandle(ref, () => (o: number | null) => {
    if (aside.current?.offsetParent != null) setOrig(o);
  }, []);
  // a re-run: the index names another row now
  const [seen, setSeen] = useState(result);
  if (seen !== result) {
    setSeen(result);
    setOrig(null);
  }
  const cells = orig == null ? undefined : rows[orig];
  // every value, as the rail promises: the displayed columns first, then the ones a preset hides (as the tray)
  const order = useMemo(() => {
    const seen = new Set(colOrder);
    return [...colOrder, ...columns.flatMap((_, i) => (seen.has(i) ? [] : [i]))];
  }, [colOrder, columns]);
  return (
    <aside
      ref={aside}
      aria-label="Row detail"
      className="scrollbar-visible relative hidden max-h-[34rem] overflow-y-auto rounded-lg border border-border/60 bg-card p-3 xl:block"
    >
      {cells && orig != null ? (
        <>
          <div className="mb-2">
            <p className="font-display text-base font-bold leading-tight">{rowName(cells, label, id) ?? `Row ${orig + 1}`}</p>
            {rowName(cells, label, id) != null ? (
              <p className="font-mono text-[10px] uppercase text-muted-foreground">row {orig + 1}</p>
            ) : null}
          </div>
          <dl className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-xs">
            {order.map((c) => {
              const name = columns[c];
              const blank = shown.blanked.has(name);
              // a rebased value has no percentile bar: its X_pct is the native basis's
              const src = blank || shown.sourced.has(name) ? undefined : pcts.get(c);
              if (src?.col === c) return null; // an X_pct: drawn as its X's bar
              const raw = src ? cells[src.col] : null;
              const p = raw == null || raw === "" ? null : asPercentile(Number(raw), src!.scale);
              return (
                <Fragment key={name}>
                  <dt className="truncate font-mono text-muted-foreground" title={name}>
                    {name}
                  </dt>
                  <dd className="truncate text-right font-display text-[13px] tabular-nums" title={blank ? "no variant on this basis" : (cells[c] ?? "")}>
                    {blank ? "—" : (formatCell(cells[c]) ?? "∅")}
                  </dd>
                  {src ? (
                    <dd className="col-span-2 mb-1 flex items-center gap-2" title={`${columns[src.col]}: ${p == null ? "none" : ordinal(p)}`}>
                      <span className="relative h-1.5 flex-1 rounded-full bg-chart-div-mid">
                        {p != null ? (
                          <span
                            className={cn("absolute inset-y-0", p >= 50 ? "left-1/2 bg-chart-div-pos-3" : "right-1/2 bg-chart-div-neg-3")}
                            style={{ width: `${Math.abs(Math.min(100, Math.max(0, p)) - 50)}%` }}
                          />
                        ) : null}
                        <span className="absolute -inset-y-0.5 left-1/2 w-px bg-muted-foreground/60" />
                      </span>
                      <span className="w-14 text-right font-mono text-[10px] text-muted-foreground">
                        {p == null ? "∅" : ordinal(p)}
                        <span className="sr-only"> percentile</span>
                      </span>
                    </dd>
                  ) : null}
                </Fragment>
              );
            })}
          </dl>
        </>
      ) : (
        <p className="font-inter text-xs text-muted-foreground">Hover a row, or move the focus to one, to see all its values.</p>
      )}
    </aside>
  );
});
