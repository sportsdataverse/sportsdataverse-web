import { ArrowDown, ArrowUp, Flame, GripVertical, ListFilter } from "lucide-react";
import { cn } from "@lib/utils";
import { COLUMN_GLOSSARY, columnTip } from "@lib/platform/glossary";
import { basisLabel } from "@lib/platform/gridState";
import type { HeaderLabel, Rebased } from "@lib/platform/gridRegistry";
import type { useGridColumns } from "@hooks/useGridColumns";

interface HeaderProps {
  controls: ReturnType<typeof useGridColumns>;
  columns: string[];
  types?: Record<string, string>;
  colOrder: number[];
  frozen: number;
  preset: string | null;
  groups: Set<number>;
  heads: HeaderLabel[];
  nOf: Map<number, number>;
  basis: string | null;
  onBasis: Rebased;
  isEncoded: (column: number) => boolean;
}

export default function GridHeader({
  controls, columns, types, colOrder, frozen, preset, groups, heads, nOf, basis, onBasis, isEncoded,
}: HeaderProps) {
  const {
    hashRef, hashW, sort, filters, setFilters, filterOpen, setFilterOpen, filterInputRef,
    dragCol, setDragCol, headerClick, dropOn,
  } = controls;

  return (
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
          const encoded = !source && !blank && isEncoded(ci);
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
              onDrop={() => dropOn(ci, preset ? frozen : null)}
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
                    aria-label={`Filter ${name}`}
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
  );
}
