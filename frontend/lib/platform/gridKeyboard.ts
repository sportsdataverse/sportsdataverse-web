/** Navigation uses displayed positions. Selection is translated to the original
 * row by the grid only after clamping, so a boundary key still selects a row. */
const PAGE = 20;

export type Cell = { r: number; c: number };

export function moveCell(key: string, ctrl: boolean, { r, c }: Cell, rows: number, cols: number) {
  if (!rows || !cols) return null;
  const lastRow = rows - 1;
  const lastCol = cols - 1;
  switch (key) {
    case "ArrowDown": return { r: Math.min(lastRow, r + 1), c, select: true };
    case "ArrowUp": return { r: Math.max(0, r - 1), c, select: true };
    case "ArrowRight": return { r, c: Math.min(lastCol, c + 1), select: true };
    case "ArrowLeft": return { r, c: Math.max(0, c - 1), select: true };
    case "PageDown": return { r: Math.min(lastRow, r + PAGE), c, select: true };
    case "PageUp": return { r: Math.max(0, r - PAGE), c, select: true };
    case "Home": return { r: ctrl ? 0 : r, c: 0, select: ctrl };
    case "End": return { r: ctrl ? lastRow : r, c: lastCol, select: ctrl };
    default: return null;
  }
}

const shortcuts = ["f", "s", "a", "d", "h", "b", "p", "c", "z", "q", "w", "e", "escape"] as const;

/** Leave browser shortcuts such as Cmd+C and Ctrl+F alone. */
export function gridShortcut(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.toLowerCase();
  return shortcuts.find((shortcut) => key === shortcut);
}
