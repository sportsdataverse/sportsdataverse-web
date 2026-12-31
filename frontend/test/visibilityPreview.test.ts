import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, flagVar, FLAGS, type Viewer } from "../lib/flags.ts";
import { compareVisibility, surfaces, visibility, visitors } from "../lib/visibilityPreview.ts";

const member: Viewer = { isOrgMember: true, role: "member" };
const admin: Viewer = { ...member, role: "admin" };
const visible = (v: Viewer, env = {}) => visibility(v, env).filter(r => r.visible).length;

test("all viewer labels are unique and signed-out visitors have no plan", () => {
  assert.equal(new Set(visitors.map(v => v.label)).size, 25);
  assert.equal(visitors[0].viewer.plan, null);
  assert.deepEqual(new Set(surfaces.map(r => r.flag)), new Set(Object.keys(FLAGS)));
});

test("plans and the navigation entry have a separate member preview", () => {
  assert.equal(visible({}), 0);
  assert.equal(visible(member), 2);
  assert.equal(visible(admin, { SDV_FLAG_PRICING: "on,off" }), 2);
  assert.equal(visible({ plan: "pro" }, { SDV_FLAG_PRICING: "pro" }), 0);
});

test("route decisions agree with the request resolver and the pricing membership guard", async () => {
  for (const rule of ["off", "admin", "member", "pro,academic", "member,team", "on", "on,off"]) {
    const env = Object.fromEntries(surfaces.map(r => [flagVar(r.flag), rule]));
    for (const { viewer } of visitors) {
      const results = visibility(viewer, env);
      for (const [i, route] of surfaces.entries()) {
        if (route.link || route.href === "/pricing") continue;
        const expected = (route.flag !== "pricing" || rule === "on" || viewer.isOrgMember) &&
          await decide(route.flag, async () => ({ ...viewer, owner: "example" }), async () => viewer.plan, env);
        assert.equal(results[i].visible, expected, rule + route.href);
      }
    }
  }
});

test("cross links require both pages and footer requires public access", () => {
  const env = { SDV_FLAG_API_DOCS: "team", SDV_FLAG_GRAPHQL_DOCS: "on" };
  assert.equal(visible({}, env), 1);
  assert.equal(visible({ plan: "scale" }, env), 1);
  assert.equal(visible({ plan: "team" }, env), 5);
  assert.equal(visible(admin, env), 7);
});

test("filters refer to the first viewer and differences are symmetric", () => {
  const a = visibility({}, {}), b = visibility(member, {});
  assert.equal(compareVisibility(a, b, "Differences").length, 2);
  assert.equal(compareVisibility(b, a, "Visible").length, 2);
  assert.equal(compareVisibility(a, b, "Unavailable").length, surfaces.length);
  assert.equal(compareVisibility(a, a, "Differences").length, 0);
  assert.equal(compareVisibility(a, b, "Pages").length, 8);
  assert.equal(compareVisibility(a, b, "Links").length, 6);
});
