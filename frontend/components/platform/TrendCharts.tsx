"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { chartVar, type CategoricalSlot } from "@lib/platform/chartTokens";
import { niceTicks } from "@lib/platform/scales";
import {
  bandRuns,
  bandWithin,
  capPanels,
  endLabels,
  formatValue,
  panelValue,
  panelXTicks,
  sharedDomain,
  type BandPoint,
  type TeamGroup,
} from "@lib/platform/trends";
import { type TrendPoint } from "@lib/platform/trendQueries";

export type TrendSeries = { team: string; slot: CategoricalSlot; points: TrendPoint[] };
/** One conference or division's panels: every member's points (the members
 *  with rows for the stat), the league band, and the season it was named in. */
export type Panels = { label: string; season: string; group: TeamGroup; series: { team: string; points: TrendPoint[] }[]; band: BandPoint[] };

/** An x value as read: a season as is, a week with what the source's week
 *  number means ("Through week 5", "Entering week 5"). */
export const xText = (weekLabel: string | undefined, x: number) => (weekLabel ? `${weekLabel} ${x}` : String(x));

/** A line swatch in the series' slot colour. */
function Swatch({ slot }: { slot: CategoricalSlot }) {
  return (
    <svg viewBox="0 0 16 12" className="h-3 w-4 shrink-0" aria-hidden="true">
      <line x1={1} x2={15} y1={6} y2={6} stroke={chartVar(slot)} strokeWidth={3} strokeLinecap="round" />
    </svg>
  );
}

/** The league band's swatch: its neutral fill with the dashed mean line. */
export function BandSwatch() {
  return (
    <svg viewBox="0 0 16 12" className="h-3 w-4 shrink-0" aria-hidden="true">
      <rect x={0} y={1} width={16} height={10} fill={chartVar("div-mid")} />
      <line x1={0} x2={16} y1={6} y2={6} className="stroke-muted-foreground" strokeWidth={1.5} strokeDasharray="3 2" />
    </svg>
  );
}

/** Legend and hover readout in one: every team's name beside its colour, and
 *  its value (and producer rank, where the row has one) at the hovered x (the
 *  latest one otherwise); then the league mean there and how many teams it
 *  averages. HTML, not SVG text, so it stays readable at phone width; long
 *  names wrap. */
export function TrendsLegend({
  series,
  band,
  population,
  meanDigits,
  x,
  weekLabel,
}: {
  series: TrendSeries[];
  band: BandPoint[];
  /** Whose mean: "League", or "D-I" where the band is one division. */
  population: string;
  /** The mean's decimals, to match the teams' own display (hoops). */
  meanDigits?: number;
  x: number;
  weekLabel?: string;
}) {
  const league = band.find((b) => b.x === x);
  return (
    <div data-testid="trends-legend" className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 font-inter text-sm">
      <span className="font-mono text-xs font-semibold">{xText(weekLabel, x)}</span>
      {series.map((s) => {
        const p = s.points.find((q) => q.x === x);
        return (
          <span key={s.team} className="flex items-center gap-2">
            <Swatch slot={s.slot} />
            <span>
              {s.team} <span className="tabular-nums text-muted-foreground">{p ? p.display : "–"}</span>
              {p?.rank ? (
                <span data-testid="trends-rank" className="ml-1.5 text-xs tabular-nums text-muted-foreground">
                  {p.rank}
                </span>
              ) : null}
            </span>
          </span>
        );
      })}
      {band.length ? (
        <span data-testid="trends-league" className="flex items-center gap-2">
          <BandSwatch />
          <span>
            {population} mean ± 1 SD{" "}
            <span className="tabular-nums text-muted-foreground">
              {league ? `${formatValue(league.mean, meanDigits)} (n = ${league.n})` : "–"}
            </span>
          </span>
        </span>
      ) : null}
    </div>
  );
}

/** The chart is drawn at its box's real pixel width (not a scaled viewBox),
 *  so axis text and end labels keep their size on a phone. */
function useBoxWidth(ref: React.RefObject<HTMLDivElement | null>): number {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

const LABEL_PX = 12; // end-label font size; also its collision gap (+2)
const CHAR_PX = 6.6; // ~Inter 12px average advance, for truncating end labels

export function TrendChart({
  series,
  band,
  label,
  weekLabel,
  hover,
  onHover,
}: {
  series: TrendSeries[];
  band: BandPoint[];
  label: string;
  weekLabel?: string;
  hover: number | null;
  onHover: (x: number | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const W = useBoxWidth(box);
  const H = 300;
  // The right gutter holds the end labels: wide enough for most full names on
  // desktop, truncated (full name in the legend and the <title>) on a phone.
  const gutter = Math.round(Math.min(180, Math.max(92, W * 0.24)));
  const pad = { l: 48, r: gutter, t: 12, b: 26 };
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b);
  // The band is in the y domain, so it is never clipped.
  const { lo, hi } = sharedDomain(series, band) ?? { lo: 0, hi: 1 };
  const span = hi - lo || Math.abs(hi) || 1;
  const yLo = lo - span * 0.08;
  const yHi = hi + span * 0.08;
  const [x0, x1] = [xs[0], xs[xs.length - 1]];
  const plotW = W - pad.l - pad.r;
  const x = (v: number) => pad.l + ((v - x0) / (x1 - x0 || 1)) * plotW;
  const y = (v: number) => pad.t + (1 - (v - yLo) / (yHi - yLo)) * (H - pad.t - pad.b);
  const ticks = niceTicks(yLo, yHi, 4);
  const xStep = Math.max(1, Math.ceil(xs.length / Math.max(1, Math.floor(plotW / 44))));
  const ends = series.map((s) => s.points[s.points.length - 1]);
  // Labels in one column at the plot's right edge: a line that ends early
  // (its season finished in an earlier week) keeps its label out of the plot.
  const labels = endLabels(
    ends.map((p) => y(p.value)),
    W - pad.r,
    LABEL_PX + 2,
    pad.t + LABEL_PX / 2,
    H - pad.b - LABEL_PX / 2
  );
  const maxChars = Math.floor((gutter - 16) / CHAR_PX);
  const clip = (t: string) => (t.length > maxChars ? `${t.slice(0, maxChars - 1)}…` : t);

  /** Pointer x → nearest x with data on any line. */
  function xAt(e: React.MouseEvent<SVGSVGElement>): number {
    const vx = e.clientX - e.currentTarget.getBoundingClientRect().left;
    return xs.reduce((best, v) => (Math.abs(x(v) - vx) < Math.abs(x(best) - vx) ? v : best), x0);
  }

  return (
    <div ref={box} className="w-full">
      {W > 0 ? (
        <svg
          data-testid="trends-chart"
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="block"
          role="img"
          aria-label={`${label} by ${weekLabel ? "week" : "season"}`}
          onMouseMove={(e) => onHover(xAt(e))}
          onMouseLeave={() => onHover(null)}
        >
          {/* The league band under everything, in the neutral diverging midpoint
              (never amber, never a team slot); it takes no pointer events. */}
          <g data-testid="trends-band" pointerEvents="none">
            {bandRuns(band, xs).map((run) => (
              <polygon
                key={run[0].x}
                points={[...run.map((b) => [b.x, b.hi]), ...[...run].reverse().map((b) => [b.x, b.lo])]
                  .map(([bx, by]) => `${x(bx!).toFixed(1)},${y(by!).toFixed(1)}`)
                  .join(" ")}
                fill={chartVar("div-mid")}
              />
            ))}
          </g>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeDasharray="4 4" />
              <text
                x={pad.l - 6}
                y={y(tick) + 4}
                textAnchor="end"
                className="fill-current font-inter text-[11px] text-muted-foreground"
              >
                {tick}
              </text>
            </g>
          ))}
          {xs.map((s, i) =>
            i % xStep === 0 ? (
              <text
                key={s}
                x={x(s)}
                y={H - 8}
                textAnchor="middle"
                className="fill-current font-inter text-[10px] text-muted-foreground"
              >
                {s}
              </text>
            ) : null
          )}
          <g data-testid="trends-mean" data-mean={band.map((b) => `${b.x}:${b.mean}`).join(" ")} pointerEvents="none">
            {bandRuns(band, xs, false).map((run) => (
              <polyline
                key={run[0].x}
                points={run.map((b) => `${x(b.x).toFixed(1)},${y(b.mean).toFixed(1)}`).join(" ")}
                fill="none"
                className="stroke-muted-foreground"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            ))}
          </g>
          {series.map((s) =>
            s.points.length > 1 ? (
              <polyline
                key={s.team}
                data-team={s.team}
                points={s.points.map((p) => `${x(p.x).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")}
                fill="none"
                stroke={chartVar(s.slot)}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            ) : (
              <circle
                key={s.team}
                data-team={s.team}
                cx={x(s.points[0].x)}
                cy={y(s.points[0].value)}
                r={3}
                fill={chartVar(s.slot)}
              />
            )
          )}
          {/* Direct end labels: text in the foreground colour (cat-3/cat-5 are
              under 3:1 on light card), tied to the line by a slot-coloured leader.
              A line that ends early gets a dot at its real last point and a faint
              dotted leader, so the leader never reads as a value held to the edge. */}
          {series.map((s, k) => {
            const p = ends[k];
            const [ex, ey, l] = [x(p.x), y(p.value), labels[k]];
            const early = ex < l.x - 1;
            return (
              <g key={s.team} data-testid="trends-end-label">
                <title>{`${s.team}: ${xText(weekLabel, p.x)} ${p.display}`}</title>
                {early ? <circle cx={ex} cy={ey} r={2.5} fill={chartVar(s.slot)} /> : null}
                <polyline
                  points={`${ex + 3},${ey} ${l.x + 3},${ey} ${l.x + 9},${l.y}`}
                  fill="none"
                  stroke={chartVar(s.slot)}
                  strokeWidth={1.5}
                  strokeDasharray={early ? "2 3" : undefined}
                  strokeOpacity={early ? 0.5 : undefined}
                />
                <text
                  x={l.x + 12}
                  y={l.y}
                  dominantBaseline="middle"
                  className="fill-foreground font-inter text-[12px]"
                >
                  {clip(s.team)}
                </text>
              </g>
            );
          })}
          {hover != null ? (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="stroke-score" strokeWidth={1} />
              {series.map((s) => {
                const p = s.points.find((q) => q.x === hover);
                return p ? (
                  <circle
                    key={s.team}
                    cx={x(hover)}
                    cy={y(p.value)}
                    r={4}
                    fill={chartVar(s.slot)}
                    className="stroke-background"
                    strokeWidth={1.5}
                  />
                ) : null;
              })}
            </g>
          ) : null}
        </svg>
      ) : null}
      {weekLabel ? (
        <p className="text-center font-inter text-xs text-muted-foreground" style={{ paddingRight: gutter - 48 }}>
          {weekLabel}
        </p>
      ) : null}
    </div>
  );
}

/** Panel geometry: the left column's pad holds the y ticks, every other panel
 *  keeps a sliver; the bottom row's pad holds the x ticks. Every plot is the
 *  same size, so shapes compare across panels. */
const PANEL = { l: 38, s: 6, r: 6, t: 4, b: 16, gap: 8 };

/** Context lines: `muted-foreground` at this opacity. `border` measured
 *  1.08:1 (light) / 1.03:1 (dark) on the band, where most of them sit; this is
 *  1.78 / 1.95:1 on the band and 1.87 / 2.14:1 on the panel, and the team's
 *  own line is still 8.2 / 5.4:1 against it. */
const CONTEXT_OPACITY = 0.4;

export function ContextSwatch() {
  return (
    <svg viewBox="0 0 16 12" className="h-3 w-4 shrink-0" aria-hidden="true">
      <line
        x1={1}
        x2={15}
        y1={6}
        y2={6}
        className="stroke-muted-foreground"
        strokeOpacity={CONTEXT_OPACITY}
        strokeWidth={1.5}
      />
    </svg>
  );
}

/** One conference or division, a panel per team (A–Z, at most MAX_PANELS),
 *  all on one y domain and one x range. In each panel the team's own line is
 *  in the text ink, or its overlay colour once picked (colour follows the
 *  team); every other member is a faint context line over the league band.
 *  No hover: small multiples are read by shape, and each title carries the
 *  team's latest value. A panel is a button that adds its team to the
 *  overlay. */
export function SmallMultiples({
  panels,
  slotOf,
  onAdd,
  weekLabel,
}: {
  panels: Panels;
  slotOf: Map<string, CategoricalSlot>;
  onAdd: (team: string) => void;
  weekLabel?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const W = useBoxWidth(box);
  const { shown } = capPanels(panels.group.teams);
  const all = panels.series;
  const pointsOf = new Map(all.map((s) => [s.team, s.points]));
  const xs = [...new Set(all.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b);
  const band = bandWithin(panels.band, xs);
  const d = sharedDomain(all, band);
  // 2 columns on a phone, 3-4 on a desktop; the plots share what is left.
  const cols = W < 560 ? 2 : W < 900 ? 3 : 4;
  const plotW = Math.max(40, Math.floor((W - PANEL.l - (cols - 1) * (PANEL.s + PANEL.gap) - cols * PANEL.r) / cols));
  const plotH = Math.round(Math.min(110, Math.max(64, plotW * 0.55)));
  const span = d ? d.hi - d.lo || Math.abs(d.hi) || 1 : 1;
  const [yLo, yHi] = d ? [d.lo - span * 0.08, d.hi + span * 0.08] : [0, 1];
  const [x0, x1] = [xs[0], xs[xs.length - 1]];
  // Coordinates inside a plot: each panel shifts its plot by its own left pad.
  const px = (v: number) => ((v - x0) / (x1 - x0 || 1)) * plotW;
  const py = (v: number) => PANEL.t + (1 - (v - yLo) / (yHi - yLo)) * plotH;
  const path = (pts: readonly { x: number; value: number }[]) =>
    pts.map((p) => `${px(p.x).toFixed(1)},${py(p.value).toFixed(1)}`).join(" ");
  const lines = new Map(all.map((s) => [s.team, path(s.points)]));
  const fills = bandRuns(band, xs).map((run) =>
    [...run.map((b) => [b.x, b.hi!]), ...[...run].reverse().map((b) => [b.x, b.lo!])]
      .map(([bx, by]) => `${px(bx).toFixed(1)},${py(by).toFixed(1)}`)
      .join(" ")
  );
  const means = bandRuns(band, xs, false).map((run) => path(run.map((b) => ({ x: b.x, value: b.mean }))));
  const ticks = niceTicks(yLo, yHi, 3);
  const xTicks = panelXTicks(xs, plotW);
  const domain = `${yLo}:${yHi}`;
  const xLabel = (x: number) => (weekLabel ? `wk ${x}` : String(x));

  return (
    <div ref={box} className="w-full min-w-0">
      {W > 0 && d ? (
        <div
          data-testid="trends-multiples"
          className="grid gap-2"
          style={{
            gridTemplateColumns: `${PANEL.l + plotW + PANEL.r}px repeat(${cols - 1}, ${PANEL.s + plotW + PANEL.r}px)`,
          }}
        >
          {shown.map((team, i) => {
            const left = i % cols === 0;
            const bottom = i + cols >= shown.length; // no panel below it
            const ox = left ? PANEL.l : PANEL.s;
            const own = pointsOf.get(team);
            const value = panelValue(own ?? [], x1, xLabel);
            const slot = slotOf.get(team);
            return (
              <button
                key={team}
                type="button"
                data-testid="trends-panel"
                data-team={team}
                aria-label={slot ? `${team} (${value}), in overlay` : `Add ${team} (${value}) to the overlay`}
                aria-disabled={slot ? true : undefined}
                onClick={() => {
                  if (!slot) onAdd(team);
                }}
                // Share title, value and plot rows. A wrapped overlay label must
                // move all plots in this row down together, including on phones.
                className={`row-span-3 grid min-w-0 grid-cols-1 grid-rows-subgrid items-start gap-y-0 rounded-md text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  slot ? "cursor-default" : "hover:bg-muted/60"
                }`}
              >
                <span
                  data-testid="trends-panel-title"
                  title={team}
                  className="block truncate font-inter text-xs font-medium"
                  style={{ paddingLeft: ox }}
                >
                  {team}
                </span>
                <span
                  className="flex min-w-0 flex-wrap items-center gap-x-1 font-inter text-xs tabular-nums text-muted-foreground"
                  style={{ paddingLeft: ox }}
                >
                  {value}
                  {slot ? (
                    <span className="inline-flex items-center gap-1 text-foreground">
                      <Swatch slot={slot} />
                      In overlay
                    </span>
                  ) : null}
                </span>
                <svg
                  width={ox + plotW + PANEL.r}
                  height={PANEL.t + plotH + (bottom ? PANEL.b : 4)}
                  className="block"
                  aria-hidden="true"
                  data-testid="trends-panel-plot"
                  data-y-domain={domain}
                >
                  {left
                    ? ticks.map((tick) => (
                        <text
                          key={tick}
                          x={ox - 4}
                          y={py(tick) + 3}
                          textAnchor="end"
                          className="fill-current font-inter text-[10px] text-muted-foreground"
                        >
                          {tick}
                        </text>
                      ))
                    : null}
                  {bottom
                    ? xTicks.map((t) => (
                        <text
                          key={t.x}
                          x={ox + px(t.x)}
                          y={PANEL.t + plotH + 12}
                          textAnchor={t.anchor}
                          className="fill-current font-inter text-[10px] text-muted-foreground"
                        >
                          {t.x}
                        </text>
                      ))
                    : null}
                  <g transform={`translate(${ox},0)`}>
                    {fills.map((pts) => (
                      <polygon key={pts} points={pts} fill={chartVar("div-mid")} />
                    ))}
                    {ticks.map((tick) => (
                      <line key={tick} x1={0} x2={plotW} y1={py(tick)} y2={py(tick)} className="stroke-border" strokeDasharray="2 3" />
                    ))}
                    {means.map((pts) => (
                      <polyline key={pts} points={pts} fill="none" className="stroke-muted-foreground" strokeWidth={1} strokeDasharray="4 3" />
                    ))}
                    {all.map((s) =>
                      s.team !== team && s.points.length > 1 ? (
                        <polyline
                          key={s.team}
                          points={lines.get(s.team)}
                          fill="none"
                          className="stroke-muted-foreground"
                          strokeOpacity={CONTEXT_OPACITY}
                          strokeWidth={1}
                        />
                      ) : null
                    )}
                    {own && own.length > 1 ? (
                      <polyline
                        data-testid="trends-panel-line"
                        points={lines.get(team)}
                        fill="none"
                        stroke={slot ? chartVar(slot) : undefined}
                        className={slot ? undefined : "stroke-foreground"}
                        strokeWidth={2}
                        strokeLinejoin="round"
                      />
                    ) : own ? (
                      <circle
                        data-testid="trends-panel-line"
                        cx={px(own[0].x)}
                        cy={py(own[0].value)}
                        r={2.5}
                        fill={slot ? chartVar(slot) : undefined}
                        className={slot ? undefined : "fill-foreground"}
                      />
                    ) : null}
                  </g>
                </svg>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
