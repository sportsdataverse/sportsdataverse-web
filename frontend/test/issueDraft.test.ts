import assert from "node:assert/strict";
import test from "node:test";
import { datasets } from "../lib/publicData.ts";
import { issueText, parseIssue } from "../lib/issueDraft.ts";

const file = datasets.find(d => d.slug === "nba-schedule")!.releases[0];

function example() {
  const form = new FormData();
  form.set("kind", "value");
  form.append("field", "away_score");
  form.set("expected", "104");
  form.set("observed", "102");
  form.set("filters", "away_display_name=Boston Celtics\nhome_display_name=Indiana Pacers");
  return form;
}

test("preview keeps only requested fields and ordered filters with a pinned public source", () => {
  const form = example();
  form.set("ignored", "private.csv");
  const text = issueText(file, "game", form);
  const draft = parseIssue(text);
  assert.deepEqual(draft.fields, ["away_score"]);
  assert.deepEqual(draft.filters, ["away_display_name=Boston Celtics", "home_display_name=Indiana Pacers"]);
  assert.equal(draft.url, file.url);
  assert.equal(draft.sha256, file.sha256);
  assert.ok(!text.includes("private.csv"));
  assert.equal(JSON.stringify(draft, null, 2), text);
});

test("local mode omits typed values, filters, paths, fields and source pointers", () => {
  const form = example();
  form.set("expected", "private.csv");
  const draft = parseIssue(issueText(file, "local", form));
  assert.deepEqual(draft, {
    version: 1, source: "local", season: file.year, fields: [], kind: "value", expected: "[private]",
    observed: "[private]", filters: [], sha256: null, url: null,
  });
  assert.throws(() => parseIssue(JSON.stringify({ ...draft, expected: "private.csv" })));
});

test("reject credentials, unknown files, malformed filters and unsupported schemas", () => {
  const draft = parseIssue(issueText(file, "field", example()));
  for (const patch of [
    { expected: "" }, { observed: "Authorization: xyz" }, { filters: ["key=Bearer token"] },
    { expected: "api_key=example" }, { observed: "sdv_test_12345678" }, { url: "https://example.org" },
    { fields: ["unknown"] }, { fields: [] }, { extra: 1 }, { filters: ["invalid"] },
    { version: 2 }, { expected: " " }, { sha256: "invalid" },
  ]) assert.throws(() => parseIssue(JSON.stringify({ ...draft, ...patch })));
  assert.throws(() => parseIssue("not JSON"));
});
