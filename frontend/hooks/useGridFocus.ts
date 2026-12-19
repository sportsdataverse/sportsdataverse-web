import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { moveCell, type Cell } from "@lib/platform/gridKeyboard";
import { mountedRows, visibleRange, WINDOW_MIN } from "@lib/platform/gridVirtual";
import { revealInScroller } from "@lib/platform/scroll";

const OVERSCAN = 10;

/** Scroll `box` just enough to show view row `r`, rendered or not: every row is
 *  `rowH` tall and the top spacer keeps the tbody's top at row 0's, so the tbody
 *  (which sits below the header) places any row. */
function revealRow(box: HTMLElement, body: HTMLElement, r: number, rowH: number) {
  const top = body.getBoundingClientRect().top + r * rowH;
  revealInScroller(box, { getBoundingClientRect: () => ({ top, bottom: top + rowH }) });
}

type GridFocusOptions = {
  view: readonly { orig: number }[];
  columnCount: number;
  rowH: number;
  highlightIndex?: number | null;
  onlyQualified: boolean;
};

/** Coordinates the browser focus, the roving tab stop and a virtual window.
 * Moving a cell scrolls first, mounts the destination, then focuses it. */
export function useGridFocus({ view, columnCount, rowH, highlightIndex, onlyQualified }: GridFocusOptions) {
  const [focus, setFocus] = useState<Cell>({ r: 0, c: 0 });
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(512);
  const scrollFrame = useRef(0);
  useEffect(() => () => {
    cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = 0;
  }, []);
  const focusPending = useRef(false);
  /** A body cell has focus, or had it until its row unmounted. */
  const ownsFocus = useRef(false);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  /** A row the next view change keeps focused wherever it lands (`z`), by original index. */
  const followRow = useRef<number | null>(null);
  /** The focused cell's row, by original index (for the gate's arrival under `q`). */
  const focusedOrig = useRef<number | null>(null);

  const viewIndexByOrig = useMemo(() => {
    const m = new Map<number, number>();
    view.forEach((v, i) => m.set(v.orig, i));
    return m;
  }, [view]);

  const windowed = view.length > WINDOW_MIN;
  const win = visibleRange({ scrollTop, viewport, rowHeight: rowH, total: view.length, overscan: OVERSCAN });
  const focusRow = Math.min(focus.r, view.length - 1);
  const focusCol = Math.min(focus.c, columnCount - 1);
  const shown = mountedRows(win, focusRow);
  const tail = view.length - (shown.at(-1) ?? -1) - 1;

  function onScroll() {
    if (!windowed || scrollFrame.current) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0;
      syncScroll();
    });
  }

  /** Read the scroller into state. The sticky header covers the top of the box,
   *  so rows show in what's left of it; and it covers exactly the rows scrolled
   *  past, so the first row in view is still scrollTop / rowH. */
  function syncScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    setScrollTop(el.scrollTop);
    setViewport(el.clientHeight - (el.querySelector("thead")?.offsetHeight ?? 0));
  }
  // Becoming windowed (a filter cleared) moves no scrollbar, so no scroll event says where we are;
  // and a resize (a grid mounted hidden, then shown; a filter box opening in the header) changes
  // the room for rows without one either.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!windowed || !el) return;
    syncScroll();
    const ro = new ResizeObserver(syncScroll);
    ro.observe(el);
    const head = el.querySelector("thead");
    if (head) ro.observe(head);
    return () => ro.disconnect();
  }, [windowed]);

  // Externally-driven highlight (chart hover): bring the row into view in the
  // grid's own scroller, never the page, and render its window before paint.
  useLayoutEffect(() => {
    if (highlightIndex == null) return;
    const vi = viewIndexByOrig.get(highlightIndex);
    if (vi == null || !scrollerRef.current || !bodyRef.current) return;
    revealRow(scrollerRef.current, bodyRef.current, vi, rowH);
    if (windowed) syncScroll();
  }, [highlightIndex, viewIndexByOrig, rowH, windowed]);

  // Focus lands after the render that put its row in the window (see focusCell).
  useEffect(() => {
    if (!focusPending.current) return;
    focusPending.current = false;
    bodyRef.current?.querySelector<HTMLElement>(`[data-cell="${focus.r}-${focus.c}"]`)?.focus();
  }, [focus]);

  function focusCell(r: number, c: number) {
    const nr = Math.max(0, Math.min(view.length - 1, r));
    const nc = Math.max(0, Math.min(columnCount - 1, c));
    // Scroll first, even to a row that isn't rendered, and render that window
    // in the same pass as the focus change, so the cell exists when focused.
    if (scrollerRef.current && bodyRef.current) revealRow(scrollerRef.current, bodyRef.current, nr, rowH);
    if (windowed) syncScroll();
    focusPending.current = true;
    setFocus({ r: nr, c: nc });
  }

  // Sorting keeps the displayed position. A pin/qualifier toggle instead
  // follows the original row. A late qualifier can arrive while q is enabled.
  const restoreFocus = useEffectEvent((gateArrived: boolean) => {
    const follow = gateArrived ? focusedOrig.current : followRow.current;
    followRow.current = null;
    if (!ownsFocus.current || !view.length || !columnCount) return;
    const row = follow == null ? undefined : viewIndexByOrig.get(follow);
    focusCell(row ?? focus.r, focus.c);
  });
  const previousGate = useRef(onlyQualified);
  useLayoutEffect(() => {
    restoreFocus(onlyQualified && !previousGate.current);
    previousGate.current = onlyQualified;
  }, [view, rowH, onlyQualified, columnCount]);

  function onBodyBlur(event: React.FocusEvent<HTMLTableSectionElement>) {
    const from = event.target;
    if (event.relatedTarget) {
      // The filter input is outside the body. Typing there must never steal focus.
      if (!event.currentTarget.contains(event.relatedTarget)) ownsFocus.current = false;
    } else {
      // An unmounted cell needs restoration. A connected cell that blurred does not.
      queueMicrotask(() => {
        if (from.isConnected && !bodyRef.current?.contains(document.activeElement)) {
          ownsFocus.current = false;
        }
      });
    }
  }

  function onCellFocus(r: number, c: number, orig: number) {
    ownsFocus.current = true;
    focusedOrig.current = orig;
    setFocus({ r, c });
  }

  function navigate(event: React.KeyboardEvent, r: number, c: number, selectRow: (row: number) => void) {
    const next = moveCell(event.key, event.ctrlKey, { r, c }, view.length, columnCount);
    if (!next) return false;
    event.preventDefault();
    focusCell(next.r, next.c);
    if (next.select) selectRow(next.r);
    return true;
  }

  function hoveredRow() {
    const row = bodyRef.current?.querySelector<HTMLElement>("tr[data-row]:hover");
    return row ? view[Number(row.dataset.row)]?.orig : undefined;
  }

  function followFocusedRow(r: number) {
    followRow.current = view[r]?.orig ?? null;
  }

  function scrollByViewport(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  }

  return {
    scrollerRef, bodyRef, onScroll, onBodyBlur, onCellFocus,
    focusRow, focusCol, windowed, shown, tail,
    navigate, scrollByViewport, hoveredRow, followFocusedRow,
  };
}
