import { identityColumn, labelColumn, pinIdentity } from "./gridCompare.ts";
import { applyPreset, basesFor, presetsFor, type Preset } from "./gridRegistry.ts";
import { gridByIndex, gridByName, MAX_PINS, type GridIndexState, type GridView } from "./viewState.ts";

/** Pins by `col`'s value (the result's pinIdentity), or by original row index
 *  (as a string) when `col` is null. `keys` is in pin order. */
export type Pins = { col: string | null; keys: string[] };

/** Pins re-pointed at a (new) result: kept by id while the same id column still
 *  names every row, less the ids no longer in it; else none. */
export function keepPins(p: Pins, columns: string[], rows: (string | null)[][]): Pins {
  const id = pinIdentity(columns, rows);
  const col = id < 0 ? null : columns[id];
  if (col === null || col !== p.col) return { col, keys: [] };
  const present = new Set(rows.map((r) => r[id]));
  return { col, keys: p.keys.filter((k) => present.has(k)) };
}

/** Says how many id pins a new result lost (a shared link's, a re-run's), rather than dropping them unseen. */
export function missingNote(from: Pins, kept: Pins): string {
  const n = from.col === null ? 0 : from.keys.length - (kept.col === from.col ? kept.keys.length : 0);
  return n ? `${n} pinned ${n === 1 ? "row isn't" : "rows aren't"} in this result` : "";
}

/** Reconcile one result once. A row-only refresh preserves drag order. When
 * both rows and columns change, report all losses in the same announcement. */
export function reconcileResult(
  previous: string[],
  columns: string[],
  rows: (string | null)[][],
  rowsChanged: boolean,
  view: GridIndexState,
  pins: Pins,
) {
  const changed = previous.length !== columns.length || previous.some((name, i) => name !== columns[i]);
  if (!changed && !rowsChanged) return null;
  const kept = keepPins(pins, columns, rows);
  const missing = missingNote(pins, kept);
  if (!changed) return { pins: kept, notice: missing, schema: null };

  const { sort, filters } = gridByIndex(gridByName(view, previous), columns);
  const presets = presetsFor(columns);
  const preset = keepPreset(view.preset, presets);
  const basis = keepBasis(view.basis, basesFor(columns));
  return {
    pins: kept,
    notice: notes(missing, presetNote(view.preset, preset), basisNote(view.basis, basis)),
    schema: { sort, filters, preset, basis, order: orderFor(columns, presets, preset) },
  };
}

export const pinsOf = (v: GridView | undefined): Pins => ({ col: v?.pin?.col ?? null, keys: v?.pin?.values ?? [] });

/** The column that stays put through horizontal scroll: the label (the name a reader knows the
 *  row by), else the identity column, else none (-1). A sticky player_id alone tells a reader
 *  nothing, which is why the label comes first. */
export const frozenColumn = (columns: string[]) => {
  const label = labelColumn(columns);
  return label >= 0 ? label : identityColumn(columns);
};
/** `preset` when the result offers it, else null. */
export const keepPreset = (preset: string | null, presets: Preset[]) => (preset !== null && presets.some((p) => p.family === preset) ? preset : null);
/** The grid's `order` under `preset`: its columns behind the frozen one; without one, every column. */
export function orderFor(columns: string[], presets: Preset[], preset: string | null): number[] {
  const p = presets.find((x) => x.family === preset);
  return p ? applyPreset(columns, frozenColumn(columns), p) : columns.map((_, i) => i);
}
/** Says a preset the result lacks (a link from another table) was dropped, rather than dropping it unseen. */
export const presetNote = (from: string | null, kept: string | null) => (from !== null && kept === null ? `no ${from} preset for this result` : "");
/** `per_play` → `per play`, as the toggle, the headers and the status bar say it. */
export const basisLabel = (basis: string) => basis.replace(/_/g, " ");
/** `basis` when the result can serve it (one column at least would be sourced), else null: the native view. */
export const keepBasis = (basis: string | null, offered: string[]) => (basis !== null && offered.includes(basis) ? basis : null);
/** Says a basis the result can't serve (a link from another table) was dropped, rather than dropping it unseen. */
export const basisNote = (from: string | null, kept: string | null) => (from !== null && kept === null ? `no ${basisLabel(from)} basis for this result` : "");
export const notes = (...parts: string[]) => parts.filter(Boolean).join(" · ");

/** Selection callbacks use original indices even after filtering or sorting. */
export function originalRow(view: readonly { orig: number }[], index: number | null) {
  return index == null ? null : (view[index]?.orig ?? null);
}

export function togglePinned(pins: Pins, key: string, label: string) {
  const n = pins.keys.length;
  if (pins.keys.includes(key)) {
    return {
      pins: { ...pins, keys: pins.keys.filter((k) => k !== key) },
      notice: `Unpinned ${label}, ${n - 1} of ${MAX_PINS}`,
    };
  }
  if (n >= MAX_PINS) return { pins, notice: `${MAX_PINS} rows pinned, the most: unpin one first` };
  return {
    pins: { ...pins, keys: [...pins.keys, key] },
    notice: `Pinned ${label}, ${n + 1} of ${MAX_PINS}`,
  };
}
