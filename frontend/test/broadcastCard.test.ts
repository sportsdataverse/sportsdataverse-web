import assert from "node:assert/strict";
import test from "node:test";
import { historicalCards, drawCard } from "../lib/broadcastCard.ts";
const long = "W".repeat(48);
const game = {
  date: "2025-01-03",
  available: "2025-01-03",
  source: long,
  status: "Final",
};
function cards(records: unknown[], more = {}) {
  const source = JSON.stringify({
    team: long,
    opponent: long,
    through: "2025-01-04",
    query: "Wins through cutoff",
    records,
    ...more,
  });
  return historicalCards(
    {
      title: "Notes",
      rows: [{ Topic: long, Finding: "15", Evidence: "E1" }],
      gameRecords: [{ id: "E1", source }],
    },
    "2025-01-05",
  );
}
test("cards exclude live, stale, unsupported and forecast sources", () => {
  for (const g of [
    { status: "Live" },
    { date: "2025-01-05" },
    { available: "2025-02-01" },
  ])
    assert.equal(cards([{ ...game, ...g }]).length, 0);
  assert.equal(cards([game], { projection: {} }).length, 0);
  assert.equal(cards([game], { through: "2025-01-05" }).length, 0);
  assert.equal(
    cards([game, { ...game, source: "A" }, { ...game, source: "B" }]).length,
    0,
  );
});
test("long labels and credits use a safe bounding box and fit to measured width", () => {
  const [c] = cards([game, { ...game, source: "B".repeat(48) }]);
  const text: string[] = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      fillRect() {},
      measureText: (s: string) => ({ width: s.length * 100 }),
      fillText(s: string, x: number, y: number, w: number) {
        assert.ok(x >= 192 && x + w <= 1728 && y > 108 && y <= 972);
        text.push(s);
      },
    }),
  };
  drawCard(canvas as unknown as HTMLCanvasElement, c, "#abcdef");
  assert.deepEqual([canvas.width, canvas.height], [1920, 1080]);
  assert.ok(
    text.includes(c.attribution) &&
      text.includes(c.label) &&
      text.includes("15"),
  );
});
