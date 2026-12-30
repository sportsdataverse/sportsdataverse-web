import { test } from "node:test";
import assert from "node:assert/strict";
import { sandboxExport, sandboxPage, simulateRead } from "../lib/apiSandbox.ts";
const q = { season: 2025, limit: 3, offset: 0 };
test("two pages repeat without transport or quota", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  const ids = () =>
    [0, 3].flatMap((offset) => {
      const result = simulateRead({ ...q, offset });
      return "data" in result ? (result.data ?? []).map((g) => g.game_id) : [];
    });
  assert.deepEqual(ids(), [600, 599, 598, 597, 596, 595]);
  assert.deepEqual(ids(), ids());
  assert.equal(fetch.mock.callCount(), 0);
});
test("empty and denied requests never echo credentials", () => {
  assert.deepEqual(simulateRead({ ...q, offset: 6 }), {
    version: "mbb-demo-1",
    status: 200,
    data: [],
    next: null,
  });
  assert.equal(simulateRead({ ...q, limit: 0 }).status, 400);
  assert.equal(
    JSON.stringify(simulateRead({ ...q, token: "secret" })).includes("secret"),
    false,
  );
  assert.deepEqual(simulateRead(q, true), {
    status: 429,
    retryAfter: 30,
    version: "mbb-demo-1",
    message: "Simulated rate limit.",
  });
});

const draft = { season: "2025", limit: "3", offset: "0" };

test("blank and fractional drafts never become a URL, retry or download", () => {
  for (const field of ["season", "limit", "offset"]) {
    for (const value of ["", " ", "1.5", "1e0", "secret", "-1", "1&key=secret", "9".repeat(500)]) {
      const page = sandboxPage({ ...draft, [field]: value }, true);
      assert.equal(page.response.status, 400);
      assert.equal(page.url, null);
      assert.equal(sandboxExport(page), null);
      assert.equal(JSON.stringify(page).includes("secret"), false);
    }
  }
});

test("pages keep margins, counts and a way back from past the last row", () => {
  const first = sandboxPage({ ...draft, limit: "4" });
  assert.equal(first.previous, null);
  assert.equal(first.progress, "Games 1–4 of 6");
  assert.equal(first.response.status, 200);
  assert.equal(first.response.next, 4);
  const last = sandboxPage({ ...draft, limit: "4", offset: "4" });
  assert.equal(last.response.status, 200);
  assert.equal(last.response.next, null);
  assert.equal(last.progress, "Games 5–6 of 6");
  assert.equal(last.previous, 0);
  assert.deepEqual(last.scores?.map(s => s["Home margin"]), [7, 5]);
  assert.equal(sandboxPage({ ...draft, limit: "4", offset: "6" }).previous, 4);
  assert.equal(sandboxPage({ ...draft, offset: "100" }).previous, 3);
  assert.equal(sandboxPage({ ...draft, season: "2024", offset: "3" }).previous, null);
});

test("synthetic receipts use the submitted page and omit unrelated input", () => {
  const request = { ...draft, offset: "03", token: "secret" };
  const limited = sandboxPage(request, true);
  assert.equal(limited.response.status, 429);
  assert.equal(limited.scores, undefined);
  const retry = sandboxPage(request);
  assert.equal(limited.url, retry.url);
  assert.equal(retry.url, "/v1/mbb/schedule?season=2025&order=-game_id&limit=3&offset=3");
  assert.deepEqual(retry.response, simulateRead({ ...q, offset: 3 }));
  for (const page of [limited, retry]) {
    const json = sandboxExport(page)!;
    assert.equal(json.includes("secret"), false);
    assert.deepEqual(JSON.parse(json), {
      synthetic: true, request: { method: "GET", url: page.url }, response: page.response,
    });
  }
});
