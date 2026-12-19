import assert from "node:assert/strict";
import { test } from "node:test";
import { gridShortcut, moveCell } from "../lib/platform/gridKeyboard.ts";
import { mountedRows, visibleRange } from "../lib/platform/gridVirtual.ts";

test("navigation selects clamped rows, plain Home and End only move the column", () => {
  const move = (key: string, ctrl = false) => moveCell(key, ctrl, { r: 2, c: 1 }, 6, 3);
  assert.deepEqual(move("Home"), { r: 2, c: 0, select: false });
  assert.deepEqual(move("End"), { r: 2, c: 2, select: false });
  assert.deepEqual(move("Home", true), { r: 0, c: 0, select: true });
  assert.deepEqual(move("End", true), { r: 5, c: 2, select: true });
  assert.deepEqual(move("PageUp"), { r: 0, c: 1, select: true });
  assert.deepEqual(move("PageDown"), { r: 5, c: 1, select: true });
  assert.deepEqual(move("ArrowRight"), { r: 2, c: 2, select: true });
  assert.equal(move("Tab"), null);
  assert.equal(moveCell("ArrowDown", false, { r: 0, c: 0 }, 0, 3), null);
});

test("shortcuts accept shifted letters and leave modified keys to the browser", () => {
  const key = { key: "P", ctrlKey: false, metaKey: false, altKey: false };
  assert.equal(gridShortcut(key), "p");
  for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
    assert.equal(gridShortcut({ ...key, [modifier]: true }), undefined);
  }
  assert.equal(gridShortcut({ ...key, key: "Tab" }), undefined);
});

test("one focus row survives on either side of the virtual window without duplicates", () => {
  const range = visibleRange({ total: 10000, rowHeight: 28, scrollTop: 2800, viewport: 84, overscan: 0 });
  assert.deepEqual(mountedRows(range, 0), [0, 100, 101, 102]);
  assert.deepEqual(mountedRows(range, 102), [100, 101, 102]);
  assert.deepEqual(mountedRows(range, 9999), [100, 101, 102, 9999]);
  assert.deepEqual(mountedRows({ start: 0, end: 0 }, -1), []);
});
