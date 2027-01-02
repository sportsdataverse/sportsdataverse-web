import test from "node:test";
import assert from "node:assert/strict";
import { atlasRoles, compatibleWebRole } from "../scripts/atlas-roles.ts";

test("index compatibility adds only seven collection grants to the isolated role", () => {
  const trial = atlasRoles("development").find(r => r.roleName === "sdv_development_runtime");
  const current = compatibleWebRole("sdv_web_development");
  assert.deepEqual(current.inheritedRoles, []);
  assert.deepEqual(current.actions.filter(r => r.action !== "CREATE_INDEX"), trial.actions);
  const indexes = current.actions.filter(r => r.action === "CREATE_INDEX");
  assert.equal(indexes.length, 1);
  assert.deepEqual(indexes[0].resources.map(r => r.collection).sort(), [
    "packages", "people", "rate_limits", "responses", "sticker_requests",
    "workspace_activation", "workspace_live_slots",
  ]);
  assert.ok(!trial.actions.some(r => r.action === "CREATE_INDEX"));
});

test("cannot issue wildcard or internal database privileges", () => {
  for (const db of [undefined, null, false, 7, ["fixture"], "", "*", "a.b", "a/b", "admin", "ADMIN", "config", "local", "system"]) {
    assert.throws(() => compatibleWebRole(db));
  }
  const grants = compatibleWebRole("fixture").actions.flatMap(({ resources }) => resources);
  assert.equal(new Set(grants.map(r => r.collection)).size, 15);
  assert.ok(grants.every(r => r.db === "fixture" && r.collection && !r.cluster));
});
