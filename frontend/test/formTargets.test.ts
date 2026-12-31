import assert from "node:assert/strict";
import test from "node:test";
import { rollingForm, formCsv } from "../lib/rollingForm.ts";

const selected = { length: "5", metric: "Allowed" };

test("lower is better for points allowed and exact targets count as met", () => {
  const r = rollingForm({ ...selected, target: "110" })!;
  const { history: h } = r;
  assert.equal(h.hits, r.windows.filter(w => w.Allowed <= 110).length);
  assert.deepEqual([h.hits, h.checks.length, h.runs.length], [69,89,20]);
  assert.deepEqual([h.longestHit?.count,h.longestMiss?.count,h.latest?.position], [30,5,30]);
  assert.equal(h.worst?.window.last, "2024-11-19");
  assert.ok(h.checks.every(c => c.hit === (c.window.Allowed <= 110)));
  const exact = rollingForm({ ...selected, target: String(r.current.Allowed) })!.history.latest!;
  assert.ok(exact.hit && exact.gap === 0);
});

test("previous blocks never overlap and historical selections exclude later comparisons", () => {
  const r = rollingForm({ ...selected, side: "Away" })!;
  const past = rollingForm(r.query(r.windows[16].end))!;
  const h = past.history;
  assert.equal(h.checks.length, 12);
  assert.equal(h.latest!.window, past.current);
  assert.equal(h.latest!.prior, past.prior);
  h.checks.forEach((c,i) => {
    assert.equal(c.prior!.end, past.games[i+4].ref);
    assert.equal(c.window.first, past.games[i+5].date);
    assert.equal(c.benchmark, past.windows[i].Allowed);
    assert.equal(c.gap, c.benchmark - c.window.Allowed);
    assert.equal(h.runs[c.run-1].hit, c.hit);
  });
  assert.equal(h.runs.reduce((n,run) => n + run.count,0), h.checks.length);
  const params = past.query(past.current.end);
  params.set("detail", "targets");
  const csv = formCsv(params)!;
  assert.equal(csv.split("\r\n").length, 13);
  assert.ok(csv.includes(past.source.sha256) && csv.includes(past.prior.end) && !csv.includes(r.current.end));
});

test("zero, negative and percentage targets preserve direction and validation", () => {
  for (const target of ["-2.5", "0", "1.25"]) {
    const r = rollingForm({ target })!;
    assert.equal(r.history.hits, r.windows.filter(w => w.Margin >= Number(target)).length);
    assert.equal(rollingForm(r.query(r.current.end))!.history.target, Number(target));
  }
  const all = rollingForm({ metric: "Win %", target: "0" })!;
  assert.equal(all.history.longestHit?.count, all.windows.length);
  assert.equal(all.history.longestMiss, null);
  assert.equal(all.history.worst, null);
  for (const query of ["target=0&target=0", "target=1.011", "target=NaN", "target=1e2",
    "target=301", "metric=Scored&target=-1", "metric=Win+%25&target=100.1"]) {
    assert.equal(rollingForm(new URLSearchParams(query)), null);
  }
});

test("early windows have no moving comparison, but a fixed target can be exported", () => {
  const r = rollingForm({})!;
  const p = r.query(r.windows[0].end);
  p.set("detail", "targets");
  assert.equal(formCsv(p), null);
  p.set("target","0");
  assert.equal(formCsv(p)!.split("\r\n").length, 2);
  assert.ok(formCsv(p)!.includes("target=0"));
});
