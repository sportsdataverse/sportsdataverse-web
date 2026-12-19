import { useLayoutEffect, useRef, useState } from "react";
import type { GridIndexState } from "@lib/platform/viewState";
import { orderFor } from "@lib/platform/gridState";
import { presetsFor } from "@lib/platform/gridRegistry";

type Schema = Pick<GridIndexState, "filters" | "sort"> & { order: number[] };

/** Keyboard and header interactions use the same underlying column indexes. */
export function useGridColumns(columns: string[], start: GridIndexState) {
  const [filters, setFilters] = useState<Record<number, string>>(start.filters);
  const [filterOpen, setFilterOpen] = useState<number | null>(null);
  const [sort, setSort] = useState<GridIndexState["sort"]>(start.sort);
  const [order, setOrder] = useState<number[]>(() => orderFor(columns, presetsFor(columns), start.preset));
  const [dragCol, setDragCol] = useState<number | null>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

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

  function resetColumns(schema: Schema) {
    setOrder(schema.order);
    setFilters(schema.filters);
    setSort(schema.sort);
    setFilterOpen(null);
    setDragCol(null);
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

  function dropOn(target: number, fixed: number | null) {
    if (dragCol == null || dragCol === target) return;
    if (dragCol === fixed || target === fixed) return; // a preset keeps the frozen column first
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

  return {
    filters, setFilters, sort, filterOpen, setFilterOpen, filterInputRef,
    order, setOrder, dragCol, setDragCol, resetColumns, dropOn,
    cycleSort, openFilter, headerClick, hashW, hashRef,
  };
}
