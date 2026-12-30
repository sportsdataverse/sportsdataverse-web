import test from "node:test";
import assert from "node:assert/strict";
import { guideExamples } from "../lib/publicGuide.ts";

test("the guide labels inaccessible examples and preserves available public routes", () => {
  const closed = guideExamples(false);
  assert.equal(closed.length, 8);
  assert.deepEqual(closed.filter(e => e.href).map(e => e.href), [
    "https://gameonpaper.com/cfb", "/data/guide?team=BOS&opponent=MIA&season=2025#compare", "/data/embeds",
  ]);
  assert.ok(closed.every(e => e.href || e.label.startsWith("Planned")));
  assert.ok(guideExamples(true).every(e => e.href && !e.label.includes("Buy")));
});
