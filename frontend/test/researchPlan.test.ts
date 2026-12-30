import test from "node:test";
import assert from "node:assert/strict";
import { researchPlan, topics } from "../lib/researchPlan.ts";
import { researchBrief, restoreProgress, saveProgress, noteLimit, fileLimit } from "../lib/researchProgress.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";
import { SITE } from "../lib/metadata.ts";

test("all 240 available research plans resolve to pinned public data, with unique task IDs", () => {
  let count = 0;
  for (const [topic] of topics) for (const season of ["2024","2025","2026"]) for (const {code:team} of sqlTeams) {
    const plan = researchPlan({topic,season,team});
    if (topic === "roster" && season === "2024") { assert.equal(plan, null); continue; }
    assert.ok(plan);
    count++;
    assert.deepEqual(researchPlan(Object.fromEntries(new URL(plan.url).searchParams)), plan);
    assert.equal(new Set(plan.steps.map(s => s.id)).size, plan.steps.length);
    assert.ok(plan.steps.every(step => new URL(step.href, SITE).origin === SITE));
    assert.equal(plan.sources.length, topic === "roster" ? 2 : 1);
    assert.ok(plan.sources.every(s => /^[a-f0-9]{64}$/.test(s.sha256)));
    if (topic === "scoring" && season === "2026") assert.match(plan.caution, /4–82/);
  }
  assert.equal(count, 240);
  for (const invalid of [{topic:"toString"}, {team:["BOS"]}, {season:"2025.0"}, {team:""}])
    assert.equal(researchPlan(invalid), null);
});

test("restored work is bound to the current checklist, known steps and exact releases", () => {
  const plan = researchPlan({topic:"roster"})!;
  const progress = {done:["field"],notes:"Some names occur twice."};
  const json = saveProgress(plan,progress);
  const data = JSON.parse(json);
  assert.deepEqual(restoreProgress(plan,json),progress);
  assert.throws(()=>restoreProgress(researchPlan({})!,json));
  for (const patch of [{version:0},{pins:[...data.pins].reverse()},{done:["field","field"]},
      {done:["unknown"]},{notes:"a".repeat(noteLimit+1)},{done:{}},{notes:1}]) {
    assert.throws(()=>restoreProgress(plan,JSON.stringify({...data,...patch})));
  }
  const work = restoreProgress(plan, JSON.stringify({...data, url:"https://example.org/foreign"}));
  const text = researchBrief(plan,work);
  assert.ok(!text.includes("foreign") && text.includes(progress.notes) && !plan.url.includes(progress.notes));
  assert.ok(plan.sources.every(s => text.includes(s.sha256) && text.includes(s.url)));
  assert.match(text,/\[x\] Check the definition/);
  assert.ok(Buffer.byteLength(saveProgress(plan,{done:plan.steps.map(s=>s.id),notes:"\u0000".repeat(noteLimit)})) < fileLimit);
});
