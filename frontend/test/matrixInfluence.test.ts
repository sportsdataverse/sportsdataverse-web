import assert from "node:assert/strict";
import test from "node:test";
import { matrixInfluence } from "../lib/matrixInfluence.ts";

const beat = (code: string) => ({ code, wins: 2, losses: 1, count: 3, scored: 240, allowed: 260 });
const lose = (code: string) => ({ code, wins: 0, losses: 1, count: 1, scored: 80, allowed: 81 });
const a = { code: "A", net: 0, rank: 1, qualified: [beat("B"), lose("C")] };

test("opponent removal recomputes both net scores before ranking and skips inactive peers", () => {
  const b = { code: "B", net: -1, rank: 2, qualified: [lose("A")] };
  const c = { code: "C", net: 0, rank: 1, qualified: [beat("A"), lose("B")] };
  const r = matrixInfluence(a, [a,b,c]);
  assert.equal(r.margin, -21/4);
  assert.deepEqual(r.rows.map(x => [x.opponent,x.rankLeft,x.placesGained]), [["B",2,-1],["C",1,0]]);
  assert.equal(r.rows[0].oppositeSigns, true);
  assert.equal(r.rows[0].marginLeft, -1);
  assert.deepEqual([r.best, r.worst], [1,2]);
  assert.equal(matrixInfluence(b,[a,b,c]).rows[0].rankLeft, null);
});

test("one-sided venue minimum keeps opponent active when no reverse matchup qualifies", () => {
  const b = { code: "B", net: 1, rank: 1, qualified: [beat("C")] };
  const r = matrixInfluence({ ...a, rank: 2 }, [a, b]);
  assert.equal(r.rows.find(x => x.opponent === "B")!.rankLeft, 2);
  assert.equal(r.rows.find(x => x.opponent === "C")!.rankLeft, 1);
  assert.deepEqual(matrixInfluence({ ...a, qualified: [], rank: null }, [b]).rows, []);
});
