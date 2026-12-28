import { test } from "node:test";
import assert from "node:assert/strict";
import { lessons, lessonLink, grade } from "../lib/coursePack.ts";

test("each semester points at a pinned public sample", () => {
  assert.deepEqual(
    lessons.map((l) => l.season),
    [2026, 2025, 2024],
  );
  assert.deepEqual(
    lessons.map((l) => [l.wins, l.average]),
    [
      [1, -2],
      [3, 8.25],
      [3, 14],
    ],
  );
  for (const l of lessons) {
    const url = new URL(lessonLink(l.hash), "https://example.com");
    assert.deepEqual([...url.searchParams], [["release", l.hash]]);
    assert.match(grade(l, String(l.wins), String(l.average)), /Both answers/);
  }
});
test("missing and malformed answers cannot count as zero", () => {
  for (const value of ["", " ", "0x10", "-2e0", "Infinity", "2.123"])
    assert.match(grade(lessons[0], "1", value), /Enter/);
  assert.match(grade(lessons[0], "0", "-2"), /Review the win/);
  assert.match(grade(lessons[0], "1", "2"), /signed margins/);
});
