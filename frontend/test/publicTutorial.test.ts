import test from "node:test";
import assert from "node:assert/strict";
import { dictionary, examples, fields, tutorialSample, tutorialUrl } from "../lib/publicTutorial.ts";
import { TIERS } from "../lib/tiers.ts";

test("four historical requests share the verified schedule fields and a bounded Free page", () => {
  const url = new URL(tutorialUrl());
  assert.equal(url.pathname, "/v1/mbb/schedule");
  assert.deepEqual(url.searchParams.get("select")?.split(","), fields);
  assert.ok(Number(url.searchParams.get("limit")) <= TIERS.free.maxRows!);
  assert.deepEqual(fields, dictionary.map(f => f.Field));
  for (const row of tutorialSample) assert.deepEqual(Object.keys(row), fields);
  assert.equal(tutorialSample[0].home_score - tutorialSample[0].away_score, 32);
  assert.equal(Object.keys(examples).length, 4);
  for (const code of Object.values(examples)) {
    assert.ok(code.includes(tutorialUrl()));
    assert.match(code, /SDV_API_KEY/);
    assert.doesNotMatch(code, /sdv_[a-z0-9]{10}|Bearer [a-z0-9]{8}/i);
  }
  url.searchParams.set("offset", "3");
  assert.equal(url.href, tutorialUrl(3));
});
