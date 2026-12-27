import test from "node:test";
import assert from "node:assert/strict";
import { workspacePost, type WorkspaceDeps } from "../lib/workspace.ts";

const req = (league = "nba") => new Request("https://example.org", { method: "POST", body: JSON.stringify({ league, owner: "gh:other", action: "catalog" }) });
const deps: WorkspaceDeps = {
  enabled: true, owner: async () => "gh:customer",
  send: async (call) => {
    assert.deepEqual(call, { owner: "gh:customer", method: "GET", path: "/v1/me/workspace/nba/tables" });
    return Response.json({ tables: ["schedule"], owner: "hidden" });
  },
};
test("nonmember uses their own eligible catalog without forwarding identity", async () => {
  const result = await workspacePost(req(), deps);
  assert.deepEqual(await result.json(), { tables: ["schedule"] });
  assert.match(result.headers.get("cache-control")!, /no-store/);
});
test("disabled, expired, suspended and malformed requests fail closed", async () => {
  assert.equal((await workspacePost(req(), { ...deps, enabled: false })).status, 404);
  assert.equal((await workspacePost(req(), { ...deps, owner: async () => undefined })).status, 401);
  assert.equal((await workspacePost(req("../admin"), deps)).status, 400);
  assert.equal((await workspacePost(req(), { ...deps, send: async () => new Response(null, { status: 403 }) })).status, 403);
});
