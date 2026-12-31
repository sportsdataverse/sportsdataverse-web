import test from "node:test";
import assert from "node:assert/strict";
import { pageResult, retryDelay, scenarios } from "../lib/responseDeck.ts";

test("permanent failures stop immediately while empty success returns a valid empty page", () => {
  const failures = scenarios.flatMap(s => s.steps).filter(s => [401,403,404,422].includes(s.status));
  assert.deepEqual(failures.map(s => s.status), [401,403,404,422]);
  assert.ok(failures.every(s => s.stop && !s.ids));
  assert.deepEqual(pageResult('{"ids":[],"next":null}').ids, []);
});

test("unsafe pages and network errors never deliver records or advance cursors", () => {
  for (const page of [pageResult("["), pageResult('{"ids":[1,"2"],"next":"p"}'),
    pageResult('{"ids":[3]}'), scenarios[0].steps[1]]) {
    assert.equal(page.ids, undefined);
    assert.equal(page.cursor, undefined);
    assert.equal(page.stop, false);
  }
});

test("retry-after seconds and dates keep distinct relative and absolute semantics", () => {
  assert.deepEqual(retryDelay("3"), { delayMs: 3000 });
  assert.deepEqual(retryDelay("Thu, 01 Jan 2026 12:00:08 GMT"), { resumeAtMs: 8000 });
  assert.deepEqual(retryDelay("Thu, 01 Jan 2026 11:59:59 GMT"), { resumeAtMs: 0 });
  assert.throws(() => retryDelay("yesterday"));
});
