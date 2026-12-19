"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ArrowDown, ArrowUp, CircleMinus, CirclePlus, Flame, GripVertical, ListFilter, X } from "lucide-react";
import { cn } from "@lib/utils";
import { apiRows } from "@lib/platform/queryRun";
import { belowNote, belowQualifier, categoryOf, metricColumns, nSiblings, QUALIFIER_VOLUME, qualifierMin } from "@lib/platform/gridQualifier";
import { formatValue } from "@lib/platform/trends";
import { COLUMN_GLOSSARY, columnTip } from "@lib/platform/glossary";
import { useGridFocus } from "@hooks/useGridFocus";
import { gridShortcut } from "@lib/platform/gridKeyboard";
import { WINDOW_MIN } from "@lib/platform/gridVirtual";
import {
  keepPins, missingNote, pinsOf, frozenColumn, keepPreset, orderFor,
  presetNote, basisLabel, keepBasis, basisNote, notes,
  originalRow, togglePinned, type Pins,
} from "@lib/platform/gridState";
import { labelColumn } from "@lib/platform/gridCompare";
import { basesFor, groupStarts, headerLabels, presetsFor, rebase, validOrder } from "@lib/platform/gridRegistry";
import { columnDomain, gridShade, nextTint, effectiveTint, pctSources, type Domain, type TintMode } from "@lib/platform/scales";
import {
  EMPTY_GRID,
  formatCell,
  gridByIndex,
  gridByName,
  viewRows,
  type GridPin,
  type GridView,
} from "@lib/platform/viewState";
import { HoverRail, PinTray, rowName } from "./GridComparison";

/**
 * Keyboard-first results grid for the platform data surfaces.
 *
 * Reading model
 * - Numeric cells carry a **bucketed diverging tint** measuring distance from
 *   the column's baseline (zero for signed metrics, the median otherwise), so a
 *   dense table reads as a heatmap before you read a single number. `h`
 *   cycles delta → percentile → off: percentile mode shades `X` by the
 *   producer's `X_pct` column (among qualifiers, null stays unshaded), and is
 *   skipped when the result carries no percentiles.
 * - Numerals are set in the condensed display face with `tabular-nums`, which
 *   is what lets columns stay narrow enough to scan many at once.
 *
 * Navigation
 * - Arrows / PageUp / PageDown / Home / End move a roving cell focus
 *   (Ctrl+Home/End jump to the corners); clicking a cell selects and highlights
 *   its whole row. A frozen `#` column keeps the original row number visible
 *   through horizontal scroll.
 * - `f` filters the focused column, `s` cycles its sort, `a`/`d` scroll
 *   horizontally by a viewport, `w`/`e` change row density, `h` cycles shading.
 *   The sticky status bar carries the legend so none of it is hidden knowledge.
 * - Above 200 filtered rows only the rows in view (plus overscan) are in the
 *   DOM, between two spacer rows; every row is exactly its density's height,
 *   which is what makes a row's place computable without rendering it.
 *
 * Linking
 * - `highlightIndex`/`onRowHover`/`onRowSelect` connect the grid to external
 *   visuals (a win-probability chart, a scatter) by ORIGINAL row index, so the
 *   link survives sorting and filtering.
 *
 * Comparing
 * - `p` pins the focused row, `c` the hovered one, the ⊕ in the `#` cell either
 *   by mouse; up to MAX_PINS. Pinned rows keep their place in the sort and show
 *   side by side in a tray under the grid; `z` shows only them. A result whose id
 *   column names every row once (pinIdentity) pins by that id, which rides in the
 *   URL as `grid.pin` and survives sort, filter, reload and a re-run; without one,
 *   pins are row indices for this session only.
 * - From `xl`, a rail beside the grid shows every value of the hovered (or
 *   focused) row, each producer percentile as a bar.
 *
 * Presets, separators and the frozen column (gridRegistry.ts)
 * - A pill per registry family with 2+ base columns in the result shows only
 *   that family's columns (`grid.preset=efficiency`), behind the frozen column;
 *   `All` restores every column. A 2px left border starts each family run in
 *   the displayed order, and a header reads the registry's short label with its
 *   side (`EPA/Play Off` / `EPA/Play Def`), the raw name in its tooltip.
 * - The frozen column is the label (the name), else the identity column: it
 *   sticks behind `#` through horizontal scroll whenever it is displayed first,
 *   which a preset guarantees and a drag may undo.
 *
 * Basis (gridRegistry.ts `rebase`)
 * - A segmented control (`b` cycles it) shows every column on one basis the
 *   registry knows (`grid.basis=per_play`): a column keeps its name and place
 *   but shows its sibling variant's cells (`TEPA_off` reads `EPAplay_off`), its
 *   header tagged with the basis and its tooltip naming the sibling; a column
 *   with no such variant in the result goes blank (`—`, never another basis's
 *   values). Everything downstream (sort, filters, domains, cells, the tray,
 *   the rail) reads the rebased rows, so a sort orders by what is displayed.
 *   Heat and percentile tint are off for a rebased column (the producer's
 *   `X_pct` belongs to the native basis); `Native` is the result itself.
 *
 * Sample sizes and the qualifier
 * - An `X` with an `X_n` beside it marks its header `n`, and each cell's title
 *   carries its n.
 * - A CFB / NFL player leaderboard (`source`) gates its rows per team game
 *   (gridQualifier.ts); a row below the qualifier reads faded, unshaded, its
 *   identity and label cells full-strength, and `q` shows only the qualified
 *   (`grid.q=1`). Pinned rows always show; a selected or linked row, and the
 *   focused cell, read whole. The heat scale is then the qualified rows'. The
 *   gate is fetched for a single-season result only, after the grid renders.
 */

export type GridProps = {
  columns: string[];
  /** Row-major cells; null renders as ∅. */
  rows: (string | null)[][];
  /** Optional dtype per column (folded into the header tooltip). */
  types?: Record<string, string>;
  /** Externally-driven row highlight (original row index), e.g. from a chart. */
  highlightIndex?: number | null;
  /** Fires with the ORIGINAL row index under the pointer (null on leave). */
  onRowHover?: (index: number | null) => void;
  /** Fires when a row is selected via click/keyboard. */
  onRowSelect?: (index: number | null) => void;
  /** Sort / column filters / tint / pins / preset to start from (e.g. parsed from the URL); read
   *  on mount. Pins apply when their column is the result's pinIdentity; the ids the result
   *  lacks are dropped, and the status bar says how many. A preset the result lacks is dropped
   *  the same way. */
  initialView?: GridView;
  /** Fires with the view, keyed by column NAME, on mount and whenever sort /
   *  filters / tint / pins change. `pin` is null while pins are session-only (row
   *  indices). An effect dependency: pass a stable function (a state setter), or
   *  every render re-fires it. */
  onViewChange?: (view: GridView) => void;
  /** The Data API table the rows are (Query's, or the one an Explore file mirrors): a CFB / NFL
   *  player leaderboard fades the rows below its qualifier, which `q` hides. */
  source?: { schema: string; table: string } | null;
};

type Sort = { col: number; dir: "asc" | "desc" } | null;
const DENSITY = ["py-0.5", "py-1", "py-2"] as const;
/** Exact row height (px) per density; the tallest content + padding + border fits in each. */
const ROW_H = [24, 28, 36] as const;
export default function ResultsGrid({
  columns,
  rows,
  types,
  highlightIndex,
  onRowHover,
  onRowSelect,
  initialView,
  onViewChange,
  source,
}: GridProps) {
  const start = gridByIndex(initialView ?? EMPTY_GRID, columns);
  const [filters, setFilters] = useState<Record<number, string>>(start.filters);
  const [filterOpen, setFilterOpen] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>(start.sort);
  const [selectedRow, setSelectedRow] = useState<number | null>(null); // original index
  const [preset, setPreset] = useState<string | null>(() => keepPreset(start.preset, presetsFor(columns)));
  const [order, setOrder] = useState<number[]>(() => orderFor(columns, presetsFor(columns), start.preset));
  const [basis, setBasis] = useState<string | null>(() => keepBasis(start.basis, basesFor(columns)));
  const [dragCol, setDragCol] = useState<number | null>(null);
  const [tint, setTint] = useState<TintMode>(start.tint);
  /** `q`'s intent, kept while the result has no gate (yet), like `tint`'s. */
  const [qualified, setQualified] = useState(start.qualified);
  const [density, setDensity] = useState(1);
  const filterInputRef = useRef<HTMLInputElement>(null);
  const [pins, setPins] = useState<Pins>(() => keepPins(pinsOf(initialView), columns, rows));
  const [pinnedOnly, setPinnedOnly] = useState(false);
  /** The status bar's live message: a pin, an unpin, a refusal, pins a result lacks. */
  const [notice, setNotice] = useState(() => notes(missingNote(pinsOf(initialView), pins), presetNote(start.preset, preset), basisNote(start.basis, basis)));
  const showInRail = useRef<(orig: number | null) => void>(null);

  // Re-point the view whenever the columns change (a new query result), by NAME:
  // a sort or filter follows its column to its new position, and drops out when
  // the column is gone. Columns are compared by CONTENT — QueryBuilder rebuilds
  // its array every render, and an identity check reset sort and filters on each
  // keystroke — so `cols` (the last content-distinct array) is also a stable
  // memo/effect dependency. Adjusted during render (React's documented pattern
  // for "reset state when a prop changes"), so there's no stale frame.
  const [cols, setCols] = useState(columns);
  if (cols.join("\u0001") !== columns.join("\u0001")) {
    const next = gridByIndex(gridByName({ sort, filters, tint, pin: null, qualified, preset, basis }, cols), columns);
    setCols(columns);
    const nextPresets = presetsFor(columns);
    const keptPreset = keepPreset(preset, nextPresets);
    setPreset(keptPreset);
    setOrder(orderFor(columns, nextPresets, keptPreset));
    const keptBasis = keepBasis(basis, basesFor(columns));
    setBasis(keptBasis);
    setFilters(next.filters);
    setSort(next.sort);
    setSelectedRow(null);
    const kept = keepPins(pins, columns, rows);
    setPins(kept);
    setNotice(notes(missingNote(pins, kept), presetNote(preset, keptPreset), basisNote(basis, keptBasis)));
  }
  // A rerun with the same columns keeps sort and filters, but the selected index
  // would point at a different row. Both row sources are stable per result.
  const [lastRows, setLastRows] = useState(rows);
  if (lastRows !== rows) {
    setLastRows(rows);
    setSelectedRow(null);
    const kept = keepPins(pins, columns, rows);
    setPins(kept);
    setNotice(missingNote(pins, kept));
  }

  // Only ids reach the URL; row-index pins are this session's.
  const urlPin: GridPin | null = useMemo(
    () => (pins.col && pins.keys.length ? { col: pins.col, values: pins.keys } : null),
    [pins]
  );
  useEffect(() => {
    onViewChange?.(gridByName({ sort, filters, tint, pin: urlPin, qualified, preset, basis }, cols));
  }, [sort, filters, tint, urlPin, qualified, preset, basis, cols, onViewChange]);

  const idCol = pins.col === null ? -1 : cols.indexOf(pins.col);
  const origById = useMemo(() => new Map(idCol < 0 ? [] : rows.map((r, i) => [r[idCol], i])), [rows, idCol]);
  /** Pinned rows by ORIGINAL index, in pin order. */
  const pinned = useMemo(
    () =>
      pins.keys
        .map((k) => (idCol < 0 ? Number(k) : origById.get(k)))
        .filter((o): o is number => o !== undefined && o < rows.length),
    [pins, idCol, origById, rows.length]
  );
  const pinnedSet = useMemo(() => new Set(pinned), [pinned]);
  // The last unpin, however it happened, also leaves pinned-only.
  if (pinnedOnly && !pinned.length) setPinnedOnly(false);
  const onlyPinned = pinnedOnly && pinned.length > 0;
  const keepOnly = onlyPinned ? pinnedSet : null;

  const labelCol = labelColumn(cols);
  /** A row as the tray, the rail and the status bar name it. */
  const nameOf = (orig: number) => rowName(rows[orig], labelCol, idCol) ?? `Row ${orig + 1}`;
  /** The same with its row number, for a button's accessible name: "Ann, row 3" or "row 3". */
  const whoOf = (orig: number) => {
    const name = rowName(rows[orig], labelCol, idCol);
    return name == null ? `row ${orig + 1}` : `${name}, row ${orig + 1}`;
  };

  function togglePin(orig: number) {
    const key = idCol < 0 ? String(orig) : rows[orig][idCol]!;
    const next = togglePinned(pins, key, nameOf(orig));
    setPins(next.pins);
    setNotice(next.notice);
  }

  /** The displayed columns by original index: every column (as dragged), or a preset's subset
   *  behind the frozen one. A shorter order is fine; one naming a column twice or out of range
   *  (the last result's, for one render) shows every column. */
  const colOrder = useMemo(() => (validOrder(order, cols.length) ? order : cols.map((_, i) => i)), [order, cols]);
  const presets = useMemo(() => presetsFor(cols), [cols]);
  /** The bases this result can serve (the toggle's segments); none hides the toggle. */
  const offered = useMemo(() => basesFor(cols), [cols]);
  /** The result on `basis`: what every cell, domain, sort, filter, the tray and the rail read. The native
   *  view is `rows` itself (same reference), so nothing downstream re-memos; a basis rebuilds the rows
   *  once per [cols, rows, basis], never per render. Row identity (pins, the qualifier, the label and
   *  id columns) stays with `rows`: those columns pass through untouched. */
  const onBasis = useMemo(() => rebase(cols, rows, basis), [cols, rows, basis]);
  const data = onBasis.rows;
  /** A column showing another column's cells, or none: its native tint would lie, so it has none. */
  const rebased = (name: string) => onBasis.sourced.has(name) || onBasis.blanked.has(name);
  const frozen = frozenColumn(cols);
  /** The displayed names: separators and header labels follow the DISPLAYED order, not the result's. */
  const displayed = useMemo(() => colOrder.map((ci) => cols[ci]), [colOrder, cols]);
  const groups = useMemo(() => groupStarts(displayed), [displayed]);
  const heads = useMemo(() => headerLabels(displayed), [displayed]);
  // The # column's width, which the frozen column sticks behind: w-10 is its floor, not its width
  // (the row number and the pin button grow it: 54 px at 100 rows, more at 10k).
  const hashRef = useRef<HTMLTableCellElement>(null);
  const [hashW, setHashW] = useState(40);
  useLayoutEffect(() => {
    const el = hashRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHashW(el.offsetWidth));
    ro.observe(el);
    setHashW(el.offsetWidth);
    return () => ro.disconnect();
  }, []);

  function pickPreset(family: string | null) {
    const next = orderFor(cols, presets, family);
    setPreset(family);
    setOrder(next);
    setNotice("");
  }

  function pickBasis(next: string | null) {
    setBasis(next);
    setNotice("");
  }

  /** The longest cell per column as shown (formatCell) over the whole result, for the windowed grid's sizer row. */
  // ponytail: formats every cell once per result (~75 ms at 10k x 20, ~1.9 s at 50k x 61). If big
  // pulls stall, size by the raw decimal cut to 3 places (never narrower than what formatCell shows).
  const widest = useMemo(() => {
    if (data.length <= WINDOW_MIN) return null;
    const digits = (v: string) => v.replace(/\D/g, "").length;
    return cols.map((_, c) => {
      let w = "";
      for (const r of data) {
        const v = formatCell(r[c]) ?? "∅";
        // ponytail: character count, not measured width; a tie goes to more digits (10.25 over -0.25).
        // Measure with a canvas if a proportional face ever makes the shorter string the wider one.
        if (v.length > w.length || (v.length === w.length && digits(v) > digits(w))) w = v;
      }
      return w;
    });
  }, [cols, data]);
  /** Column → the producer percentile column that shades it, with its scale. */
  const pcts = useMemo(() => pctSources(cols, rows), [cols, rows]);
  const hasPct = pcts.size > 0;
  const shownTint = effectiveTint(tint, hasPct);
  const nOf = useMemo(() => nSiblings(cols), [cols]);

  // The leaderboard qualifier, a gate per team game (gridQualifier.ts) with its minimum read from
  // league_averages for the result's one season: the grid renders first, the rows fade when it lands.
  const board = source ? categoryOf(source.schema, source.table) : null;
  const unit = board ? QUALIFIER_VOLUME[board.category] : "";
  const volCol = cols.indexOf(unit);
  const gamesCol = cols.indexOf("team_games");
  const seasonCol = cols.indexOf("season");
  const seasons = useMemo(() => new Set(seasonCol < 0 ? [] : rows.map((r) => r[seasonCol])), [rows, seasonCol]);
  /** The first column the gate needs that the result lacks (a `select` can leave any out). */
  const missing = board ? [unit, "team_games", "season"].find((c) => !cols.includes(c)) : undefined;
  const gated = board !== null && !missing;
  const season = gated && seasons.size === 1 ? [...seasons][0] : null;
  const { data: qmin, error: qminError } = useSWR(
    season != null ? ["qualifier", source!.schema, board!.entity, board!.category, season] : null,
    ([, schema, entity, category, s]: string[]) =>
      apiRows({ schema, table: "league_averages", season: s, entity, category, select: "metric,qualifier_min,level", limit: "500" }).then(
        (r) => qualifierMin(r, schema)
      ),
    // one answer per season: a failure says "unavailable" rather than retrying behind the reader
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }
  );
  /** Each row below the qualifier (true), at or above it (false), or unknown (null, never faded); null with no gate. */
  const below = useMemo(
    () => (qmin == null ? null : rows.map((r) => belowQualifier(r[volCol], r[gamesCol], qmin))),
    [rows, volCol, gamesCol, qmin]
  );
  const onlyQualified = qualified && below !== null;
  const qminText = qmin == null ? "" : formatValue(qmin, undefined, false);
  const perGame = `${qminText} ${unit} per team game`;
  /** What `q` says when it has nothing to do. */
  const qNote = !board
    ? "no qualifier for this table"
    : missing
      ? `no qualifier: ${missing} isn't in the selected columns`
      : season == null
        ? "qualifier shown for single-season results"
        : qminError
          ? "qualifier unavailable"
          : qmin === undefined
            ? "qualifier still loading"
            : `no qualifier for ${season}`;
  /** The columns a row below the qualifier fades, by type and name (never by the values' spread). */
  const metric = useMemo(() => metricColumns(cols, rows, types), [cols, rows, types]);

  /** One encoding domain per column over the result; once a gate lands, over its qualified rows (the rows
   *  below it go unshaded, and their 1-dropback extremes would stretch the scale), unless they can't scale
   *  a column alone (fewer than 4 values, or one value), which keeps the result's. */
  const domains = useMemo<(Domain | null)[]>(
    () =>
      cols.map((name, c) => {
        const all = columnDomain(data.map((r) => r[c]), name);
        if (!all || !below) return all;
        return columnDomain(data.filter((_, i) => below[i] !== true).map((r) => r[c]), name) ?? all;
      }),
    [cols, data, below]
  );

  /** Filtered + sorted view over the DISPLAYED rows (viewRows), so a sort orders by what is on
   *  screen; every row keeps its ORIGINAL index for numbering, selection identity, and external linking. */
  const view = useMemo(
    () =>
      viewRows(
        data,
        sort,
        filters,
        keepOnly || onlyQualified
          ? // z: only the pinned rows; q: the rows below the qualifier go, a pinned row always shows
            (orig) => (!keepOnly || keepOnly.has(orig)) && (!onlyQualified || below![orig] !== true || pinnedSet.has(orig))
          : undefined
      ),
    [data, filters, sort, keepOnly, onlyQualified, below, pinnedSet]
  );

  const rowH = ROW_H[density];
  const {
    scrollerRef, bodyRef, onScroll, onBodyBlur, onCellFocus,
    focusRow, focusCol, windowed, shown, tail,
    navigate, scrollByViewport, hoveredRow, followFocusedRow,
  } = useGridFocus({ view, columnCount: colOrder.length, rowH, highlightIndex, onlyQualified });

  function selectRow(viewRow: number | null) {
    const orig = originalRow(view, viewRow);
    setSelectedRow(orig);
    onRowSelect?.(orig);
  }

  function onCellKeyDown(e: React.KeyboardEvent<HTMLTableCellElement>, r: number, c: number) {
    if (navigate(e, r, c, selectRow)) return;
    const key = gridShortcut(e);
    if (!key) return;
    if (key !== "escape") e.preventDefault();
    if (key === "f") {
      openFilter(colOrder[c]);
      return;
    }
    if (key === "s") {
      cycleSort(colOrder[c]);
      return;
    }
    if (key === "a" || key === "d") {
      scrollByViewport(key === "a" ? -1 : 1);
      return;
    }
    if (key === "h") {
      setTint(nextTint(shownTint, hasPct));
      return;
    }
    if (key === "b") {
      if (!offered.length) {
        setNotice("no other basis for this result: no column has a per game, per play or per drive sibling");
        return;
      }
      const cycle = [null, ...offered];
      pickBasis(cycle[(cycle.indexOf(basis) + 1) % cycle.length]);
      return;
    }
    if (key === "p" || key === "c") {
      // c: the row under the pointer now (a scroll moves rows under a still pointer)
      const orig = key === "p" ? view[r]?.orig : hoveredRow();
      if (orig == null) {
        setNotice("c pins the row under the pointer: none is");
        return;
      }
      // pinned-only: an unpin drops the row, so keep the focused row if it stays
      if (onlyPinned) followFocusedRow(r);
      togglePin(orig);
      return;
    }
    if (key === "z") {
      if (!pinned.length) {
        setNotice("nothing pinned: p pins the focused row");
        return;
      }
      followFocusedRow(r);
      setPinnedOnly((v) => !v);
      setNotice("");
      return;
    }
    if (key === "q") {
      if (below === null) {
        setNotice(qNote);
        return;
      }
      followFocusedRow(r);
      setQualified((v) => !v);
      setNotice("");
      return;
    }
    if (key === "w" || key === "e") {
      setDensity((d) => Math.max(0, Math.min(DENSITY.length - 1, d + (key === "e" ? 1 : -1))));
      return;
    }
    if (key === "escape") {
      if (filters[colOrder[c]]) setFilters((f) => ({ ...f, [colOrder[c]]: "" }));
      else if (selectedRow != null) selectRow(null);
      else e.currentTarget.blur();
    }
  }

  function cycleSort(c: number) {
    setSort((s) =>
      s?.col !== c ? { col: c, dir: "asc" } : s.dir === "asc" ? { col: c, dir: "desc" } : null
    );
  }

  function headerClick(c: number) {
    if (filterOpen === c) cycleSort(c);
    else openFilter(c);
  }

  function openFilter(c: number) {
    setFilterOpen(c);
    requestAnimationFrame(() => filterInputRef.current?.focus());
  }

  function dropOn(target: number) {
    if (dragCol == null || dragCol === target) return;
    if (preset && (dragCol === frozen || target === frozen)) return; // a preset keeps the frozen column first
    setOrder((o) => {
      const src = o.indexOf(dragCol);
      const dst = o.indexOf(target);
      if (src < 0 || dst < 0) return o;
      const next = [...o];
      next.splice(src, 1);
      next.splice(dst, 0, dragCol);
      return next;
    });
    setDragCol(null);
  }

  const activeFilters = Object.entries(filters).filter(([, v]) => v !== "");
  const pad = DENSITY[density];

  return (
    // From xl the rail's column is always there, so the grid's width never moves when it fills.
    <div className="min-w-0 xl:grid xl:grid-cols-[minmax(0,1fr)_16rem] xl:items-start xl:gap-4">
      <div className="flex min-w-0 flex-col">
        {presets.length || offered.length || activeFilters.length ? (
          <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-xs">
            {presets.length ? (
              <div role="group" aria-label="Column presets" className="flex flex-wrap items-center gap-1.5">
                {[null, ...presets.map((p) => p.family)].map((family) => (
                  <button
                    key={family ?? "all"}
                    type="button"
                    aria-pressed={preset === family}
                    onClick={() => pickPreset(family)}
                    title={family === null ? "Every column, in the result's order" : `Only the ${family} columns, behind the name`}
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] uppercase tracking-wide transition-colors",
                      // weight as well as fill: the chosen one reads without colour
                      preset === family ? "bg-primary font-bold text-primary-foreground" : "bg-primary/10 text-primary hover:bg-primary/20"
                    )}
                  >
                    {family ?? "All"}
                  </button>
                ))}
              </div>
            ) : null}
            {offered.length ? (
              <div role="group" aria-label="Value basis" className="flex items-center divide-x divide-border overflow-hidden rounded-md border border-border">
                {[null, ...offered].map((b) => (
                  <button
                    key={b ?? "native"}
                    type="button"
                    aria-pressed={basis === b}
                    onClick={() => pickBasis(b)}
                    title={b === null ? "Every column as the result has it (b)" : `Every column with a ${basisLabel(b)} sibling shows it in its place; the rest go blank (b)`}
                    className={cn(
                      "px-2.5 py-0.5 text-[11px] uppercase tracking-wide transition-colors",
                      // weight as well as fill: the chosen one reads without colour
                      basis === b ? "bg-primary font-bold text-primary-foreground" : "text-primary hover:bg-primary/10"
                    )}
                  >
                    {b === null ? "Native" : basisLabel(b)}
                  </button>
                ))}
              </div>
            ) : null}
            {activeFilters.map(([c, v]) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-primary"
              >
                {columns[Number(c)]} ~ “{v}”
                <button
                  aria-label={`clear ${columns[Number(c)]} filter`}
                  onClick={() => setFilters((f) => ({ ...f, [Number(c)]: "" }))}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {/* No scroll anchoring: it chased a sorted row's old DOM node, moving the view on a sort. */}
        <div
          ref={scrollerRef}
          className="scrollbar-visible max-h-[32rem] max-w-full rounded-t-lg border border-border/60 [overflow-anchor:none]"
          onMouseLeave={() => onRowHover?.(null)}
          onScroll={onScroll}
        >
          {/* border-separate keeps cell borders painted under sticky headers,
              which border-collapse drops. */}
          <table role="grid" aria-rowcount={view.length + 1} className="w-max min-w-full border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-20">
              <tr aria-rowindex={1}>
                <th
                  ref={hashRef}
                  className="sticky left-0 z-30 border-b border-r border-border/60 bg-muted px-2 py-2 text-right font-mono uppercase text-muted-foreground"
                >
                  #
                </th>
                {colOrder.map((ci, c) => {
                  const name = columns[ci];
                  const source = onBasis.sourced.get(name);
                  const blank = onBasis.blanked.has(name);
                  const encoded =
                    !source && !blank && (shownTint === "delta" ? domains[ci] !== null : shownTint === "pct" && pcts.has(ci));
                  // The frozen column sticks when it is displayed first: always under a preset (applyPreset
                  // puts it there and dropOn keeps it); otherwise wherever the reader dragged it.
                  const stuck = c === 0 && ci === frozen;
                  const head = heads[c];
                  // the registry title, then the dtype and the glossary description; an unresolved column is the glossary tip alone
                  const dtype = types?.[name];
                  const desc = COLUMN_GLOSSARY[name];
                  const tip =
                    (head.text === name ? columnTip(name, dtype) : `${head.title}${dtype ? ` (${dtype})` : ""}${desc ? ` — ${desc}` : ""}`) +
                    (source ? ` · values from ${source}` : blank ? ` · no ${basisLabel(basis!)} variant` : "");
                  return (
                    <th
                      key={name}
                      data-col={name}
                      draggable={!(preset && stuck)}
                      onDragStart={() => setDragCol(ci)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => dropOn(ci)}
                      onDragEnd={() => setDragCol(null)}
                      style={stuck ? { left: hashW } : undefined}
                      className={cn(
                        // bold was the global th rule's (and the UA th default); say it here
                        "whitespace-nowrap border-b border-r border-border/60 p-0 align-top font-bold",
                        // opaque: a translucent tint on this sticky th let scrolled rows show through
                        sort?.col === ci ? "bg-[color-mix(in_oklab,var(--color-primary)_10%,var(--color-muted))]" : "bg-muted",
                        groups.has(c) && "border-l-2 border-l-border",
                        stuck && "sticky z-30",
                        dragCol === ci && "opacity-40"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => headerClick(ci)}
                        title={tip}
                        className={cn(
                          "flex w-full cursor-grab items-center gap-1 px-3 py-2 font-mono uppercase text-muted-foreground hover:text-foreground active:cursor-grabbing",
                          (sort?.col === ci || filters[ci]) && "text-primary"
                        )}
                      >
                        <GripVertical className="size-3 opacity-30" />
                        {head.text}
                        {source || blank ? (
                          <span data-basis={blank ? "none" : basis} className="text-[9px] font-normal normal-case opacity-70">
                            {blank ? `(no ${basisLabel(basis!)})` : `· ${basisLabel(basis!)}`}
                          </span>
                        ) : null}
                        {nOf.has(ci) ? (
                          <abbr title={`sample size in ${columns[nOf.get(ci)!]}`} className="text-[9px] font-normal normal-case no-underline">
                            n
                          </abbr>
                        ) : null}
                        {encoded ? (
                          <Flame className="size-2.5 opacity-40" aria-label="value-encoded" />
                        ) : null}
                        {sort?.col === ci ? (
                          sort.dir === "asc" ? (
                            <ArrowUp className="size-3" />
                          ) : (
                            <ArrowDown className="size-3" />
                          )
                        ) : null}
                        {filters[ci] ? <ListFilter className="size-3" /> : null}
                      </button>
                      {filterOpen === ci ? (
                        <div className="px-2 pb-2">
                          <input
                            ref={filterInputRef}
                            value={filters[ci] ?? ""}
                            placeholder={`filter ${name}…`}
                            onChange={(e) => setFilters((f) => ({ ...f, [ci]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Escape" || e.key === "Enter") {
                                if (e.key === "Escape") setFilters((f) => ({ ...f, [ci]: "" }));
                                setFilterOpen(null);
                              }
                            }}
                            onBlur={() => setFilterOpen(null)}
                            className="w-full rounded border border-input bg-card px-2 py-1 font-mono text-[11px] normal-case text-foreground"
                          />
                        </div>
                      ) : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody ref={bodyRef} onBlur={onBodyBlur}>
              {/* flatMap: one flat list keyed by original index (a nested array is keyed by its
                  position, which remounts every row on each scroll and drops focus) */}
              {shown.flatMap((r, i) => {
                const { cells, orig } = view[r];
                const gap = r - (i ? shown[i - 1] + 1 : 0);
                const isSelected = selectedRow === orig;
                const isLinked = highlightIndex === orig;
                const isPinned = pinnedSet.has(orig);
                const faded = below?.[orig] === true;
                // the native counts: on a basis the volume column may be blank (plays under per play)
                const why = faded ? belowNote(rows[orig][volCol]!, rows[orig][gamesCol]!, qmin!, unit) : undefined;
                const rowBg = isSelected
                  ? "bg-primary/15"
                  : isLinked
                    ? "bg-score/15"
                    : "";
                // opaque, like the sorted header: a translucent tint on a sticky cell lets horizontally
                // scrolled cells show through. The # cell and the frozen cell share it.
                const stickBg = isSelected
                  ? "bg-[color-mix(in_oklab,var(--color-primary)_15%,var(--color-card))]"
                  : isLinked
                    ? "bg-[color-mix(in_oklab,var(--color-score)_15%,var(--color-card))]"
                    : isPinned
                      ? "bg-[color-mix(in_oklab,var(--color-primary)_8%,var(--color-card))]"
                      : null;
                return [
                  // Keyed by place, not by the row after it: the only gaps are the leading one and the
                  // one beside the focused row kept mounted out of the window. A leading spacer re-keyed
                  // by a sort was deleted mid-commit, and the content it held up collapsed long enough
                  // to clamp scrollTop.
                  gap ? (
                    <tr key={i ? "gap-focus" : "gap-head"} aria-hidden style={{ height: gap * rowH }}>
                      <td colSpan={colOrder.length + 1} />
                    </tr>
                  ) : null,
                  <tr
                    key={orig}
                    data-row={r}
                    aria-rowindex={r + 2}
                    style={{ height: rowH }}
                    onMouseEnter={() => {
                      showInRail.current?.(orig);
                      onRowHover?.(orig);
                    }}
                    className={cn("group transition-colors", rowBg, !rowBg && "hover:bg-muted/60")}
                  >
                    <td
                      title={why}
                      className={cn(
                        "sticky left-0 z-10 w-10 border-b border-r border-border/40 px-2 text-right font-mono text-muted-foreground",
                        pad,
                        stickBg ?? "bg-card"
                      )}
                    >
                      {/* a 16px line at most, so the row keeps its exact height */}
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          tabIndex={-1} // the roving tab stop stays on the cells
                          aria-label={`Pin ${whoOf(orig)}`}
                          aria-pressed={isPinned}
                          onMouseDown={(e) => e.preventDefault()} // and so does the focus
                          onClick={() => togglePin(orig)}
                          title={isPinned ? "Unpin (p)" : "Pin to compare (p)"}
                          className={cn(
                            // a 24px target around the 12px icon, drawn outside the row's layout
                            "relative rounded-sm before:absolute before:-inset-1.5 hover:text-primary",
                            isPinned ? "text-primary" : "opacity-0 group-hover:opacity-100 pointer-coarse:opacity-40"
                          )}
                        >
                          {isPinned ? <CircleMinus className="size-3" /> : <CirclePlus className="size-3" />}
                        </button>
                        {orig + 1}
                        {why ? <span className="sr-only">, {why}</span> : null}
                      </div>
                    </td>
                    {colOrder.map((ci, c) => {
                      const raw = cells[ci];
                      const name = cols[ci];
                      const blank = onBasis.blanked.has(name);
                      // a blank column has no domain, but its — sits with the numbers it stands in for
                      const numeric = domains[ci] !== null || blank;
                      // below the qualifier: no heat (its extremes would draw the strongest buckets);
                      // on another basis, none for a rebased column (its X_pct and its scale are the native one's)
                      const shade = faded || rebased(name) ? undefined : gridShade(shownTint, cells, ci, domains[ci], pcts.get(ci));
                      const n = nOf.get(ci);
                      const fades = faded && metric.has(ci);
                      // a name or an id, which columnDomain never shades: its only inline style is `left`
                      const stuck = c === 0 && ci === frozen;
                      return (
                        <td
                          key={ci}
                          data-cell={`${r}-${c}`}
                          tabIndex={focusRow === r && focusCol === c ? 0 : -1}
                          onKeyDown={(e) => onCellKeyDown(e, r, c)}
                          onFocus={() => {
                            onCellFocus(r, c, orig);
                            showInRail.current?.(orig);
                          }}
                          onClick={() => selectRow(isSelected ? null : r)}
                          title={
                            blank
                              ? `no ${basisLabel(basis!)} variant`
                              : (n === undefined ? (raw ?? "") : `${raw ?? "∅"} · n = ${cells[n] ?? "∅"}`) +
                                (fades ? ` · below the qualifier (${qminText} per team game)` : "")
                          }
                          style={stuck ? { left: hashW } : shade && !rowBg ? { backgroundColor: shade } : undefined}
                          className={cn(
                            "max-w-64 truncate whitespace-nowrap border-b border-r border-border/40 px-3 outline-none",
                            pad,
                            numeric
                              ? "font-display text-right text-[13px] tabular-nums"
                              : "font-mono",
                            groups.has(c) && "border-l-2 border-l-border",
                            // the frozen cell: sticky behind #, and opaque (sorted included) for the same reason as #
                            stuck && "sticky z-10",
                            stuck && (stickBg ?? (sort?.col === ci ? "bg-[color-mix(in_oklab,var(--color-muted)_40%,var(--color-card))]" : "bg-card")),
                            !stuck && sort?.col === ci && !shade && !rowBg && "bg-muted/40",
                            // below the qualifier the metrics recede (ids, names and text stay), at 60%:
                            // DESIGN.md's measured contrast. A selected or linked row, and the focused
                            // cell, read whole: their tints would take the faded text under 4.5:1.
                            fades && !rowBg && "opacity-60 focus:opacity-100",
                            "focus:ring-1 focus:ring-inset focus:ring-primary"
                          )}
                        >
                          {/* — is "no variant on this basis"; ∅ stays "null data" */}
                          {blank ? "—" : raw === null ? "∅" : formatCell(raw)}
                        </td>
                      );
                    })}
                  </tr>,
                ];
              })}
              {tail ? (
                <tr aria-hidden style={{ height: tail * rowH }}>
                  <td colSpan={colOrder.length + 1} />
                </tr>
              ) : null}
              {/* Sizer: a table sizes its columns to the rows it has, so without the result's
                  widest cells (here, zero-height and invisible) columns resize as the window moves.
                  Every cell clips: glyphs overflowing a zero line-height would add scroll height. */}
              {windowed && widest ? (
                <tr aria-hidden className="invisible leading-[0]">
                  {/* pl-6: the pin button and its gap */}
                  <td className="w-10 overflow-hidden border-r pl-6 pr-2 font-mono">{data.length}</td>
                  {colOrder.map((ci, c) => (
                    <td
                      key={ci}
                      className={cn(
                        "max-w-64 truncate whitespace-nowrap border-r px-3",
                        domains[ci] !== null || onBasis.blanked.has(cols[ci]) ? "font-display text-[13px] tabular-nums" : "font-mono",
                        groups.has(c) && "border-l-2 border-l-border" // the same 2 px, so the widths match
                      )}
                    >
                      {widest[ci]}
                    </td>
                  ))}
                </tr>
              ) : null}
            </tbody>
          </table>
          {view.length === 0 ? (
            <p className="py-6 text-center font-mono text-sm text-muted-foreground">
              {!onlyQualified
                ? "no rows match the column filters"
                : activeFilters.length
                  ? "no qualified row matches the column filters"
                  : "every row is below the qualifier: turn off qualified only to see them"}
            </p>
          ) : null}
        </div>

        {/* Status bar — the hotkeys are only real if they're discoverable. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-b-lg border border-t-0 border-border/60 bg-muted/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-status-success" />
            {view.length.toLocaleString("en-US")}
            {view.length !== rows.length ? ` / ${rows.length.toLocaleString("en-US")}` : ""} rows
          </span>
          {pinned.length ? (
            <span className="text-foreground">
              {pinned.length} pinned{urlPin && onViewChange ? "" : ", this session only"}
              {onlyPinned ? (
                <>
                  {" "}· pinned only, <kbd>z</kbd> shows all
                </>
              ) : null}
            </span>
          ) : null}
          {onlyQualified ? <span className="text-foreground">qualified: ≥ {perGame}</span> : null}
          {preset ? <span className="text-foreground">preset: {preset} · All shows every column</span> : null}
          {basis ? <span className="text-foreground">basis: {basisLabel(basis)} · percentile shading off for rebased columns</span> : null}
          <span role="status" className="text-foreground empty:sr-only">
            {notice}
          </span>
          <span className="hidden sm:inline">↑↓←→ move</span>
          <span className="hidden sm:inline">
            <kbd className="text-foreground">f</kbd> filter
          </span>
          <span className="hidden sm:inline">
            <kbd className="text-foreground">s</kbd> sort
          </span>
          <span className="hidden md:inline">
            <kbd className="text-foreground">a</kbd>/<kbd className="text-foreground">d</kbd> scroll
          </span>
          <span className="hidden md:inline">
            <kbd className="text-foreground">w</kbd>/<kbd className="text-foreground">e</kbd> density
          </span>
          <span className="hidden sm:inline">
            <kbd className="text-foreground">p</kbd> pin
          </span>
          <span className="hidden md:inline">
            <kbd className="text-foreground">c</kbd> pin hovered
          </span>
          <span className="hidden sm:inline">
            <kbd className="text-foreground">z</kbd> pinned only
          </span>
          {offered.length ? (
            <span className="hidden md:inline">
              <kbd className="text-foreground">b</kbd> basis
            </span>
          ) : null}
          <button
            onClick={() => setTint(nextTint(shownTint, hasPct))}
            className={cn(
              "ml-auto inline-flex items-center gap-1 uppercase hover:text-foreground",
              shownTint !== "off" && "text-primary"
            )}
            title="Shade cells: distance from the column baseline → producer percentile (X_pct) → off (h)"
          >
            <Flame className="size-3" />{" "}
            {shownTint === "pct" ? "percentile" : shownTint === "delta" ? "heat" : "no tint"} <kbd>h</kbd>
          </button>
          {below ? (
            <button
              onClick={() => setQualified((v) => !v)}
              aria-pressed={qualified}
              className={cn("uppercase hover:text-foreground", qualified && "text-primary")}
              title={`Show only the rows at or above the qualifier, ${perGame}; pinned rows always show (q)`}
            >
              qualified only <kbd>q</kbd>
            </button>
          ) : null}
        </div>

        {pinned.length ? (
          <PinTray
            columns={cols}
            rows={data}
            shown={onBasis}
            basis={basis}
            pinned={pinned}
            pcts={pcts}
            colOrder={colOrder}
            heads={[labelCol, idCol]}
            nameOf={nameOf}
            whoOf={whoOf}
            onUnpin={togglePin}
          />
        ) : null}
      </div>
      <HoverRail ref={showInRail} columns={cols} colOrder={colOrder} rows={data} result={rows} shown={onBasis} pcts={pcts} label={labelCol} id={idCol} />
    </div>
  );
}
