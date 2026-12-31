import assert from "node:assert/strict";
import { test } from "node:test";
import { combineProgress, researchHandoff, noteLimit, saveProgress, restoreProgress } from "../lib/researchProgress.ts";
import { researchPlan } from "../lib/researchPlan.ts";

const plan = researchPlan({topic:"roster"})!;
const [a,b,c] = plan.steps.map(s=>s.id);
const here = {done:[c,b], notes:"Private note"};
const file = {done:[a,b], notes:"Second note"};
test("order comes from the checklist, not import order",()=>{
  const diff = combineProgress(plan,here,file);
  assert.deepEqual(diff.done,[a,b,c]);
  assert.deepEqual(diff.added.map(s=>s.id),[a]);
  assert.deepEqual(diff.lost.map(s=>s.id),[c]);
  assert.equal(diff.notes, "Private note\n\nSecond note");
  assert.deepEqual(restoreProgress(plan,saveProgress(plan,diff)),{done:diff.done,notes:diff.notes});
});
test("identical notes, absent notes and the exact note boundary",()=>{
  const full = {done:[], notes:"a".repeat(noteLimit)};
  assert.equal(combineProgress(plan,full,full).notes, full.notes);
  assert.equal(combineProgress(plan,full,{done:[],notes:""}).overflow,0);
  assert.equal(combineProgress(plan,full,file).overflow,13);
});
test("handoff omits the notes and completed steps, retains both source pins",()=>{
  const out = researchHandoff(plan,here);
  assert.ok(!out.includes(here.notes));
  assert.ok(!out.includes(plan.steps[1].label));
  assert.ok(out.includes(plan.steps[0].label));
  assert.ok(plan.sources.every(s=>out.includes(s.sha256)));
});
