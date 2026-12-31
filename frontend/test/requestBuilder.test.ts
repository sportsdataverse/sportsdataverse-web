import assert from "node:assert/strict";
import test from "node:test";
import { encodeSegment, requestBundle, templates } from "../lib/requestBuilder.ts";
import { examples, tutorialUrl } from "../lib/publicTutorial.ts";

test("the default request stays identical to all four tutorial examples", () => {
  assert.deepEqual(requestBundle("3", "0")?.snippets, examples);
  for (const template of Object.values(templates)) {
    const bundle = requestBundle(template.limit, template.offset)!;
    const url = new URL(tutorialUrl(+template.offset));
    url.searchParams.set("limit", template.limit);
    assert.equal(bundle.url, url.href);
    for (const code of Object.values(bundle.snippets)) {
      assert.ok(code.includes(url.href) && code.includes("SDV_API_KEY"));
    }
  }
});

test("raw segments encode exactly once and numeric controls cannot inject code", () => {
  assert.equal(encodeSegment("San José/%20'"), "San%20Jos%C3%A9%2F%2520%27");
  for (const part of ["", ".", "..", "\ud800"]) assert.equal(encodeSegment(part), null);
  for (const value of ["", "01", "-1", "3.5", "1&limit=4", "1\n", "1' $KEY", "100000"]) {
    assert.equal(requestBundle(value, "0"), null);
    assert.equal(requestBundle("1", value), null);
  }
  assert.equal(requestBundle("101", "0"), null);
  assert.equal(requestBundle("0", "0"), null);
  assert.match(requestBundle("100", "99999")!.url, /limit=100&offset=99999$/);
});
