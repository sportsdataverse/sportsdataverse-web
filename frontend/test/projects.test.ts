import test from "node:test";
import assert from "node:assert/strict";
import { projectsPost } from "../lib/projects.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";

const query = initialQuery("nba","schedule");
const req = (data: unknown) => new Request("https://example.org", {method:"POST",body:JSON.stringify(data)});
test("saves only the session owner's definition and reopens it without rows", async () => {
  const input = {action:"save",query,project:"Research",name:"Games"};
  const res = await projectsPost(req({...input,query:{...query,rows:[1]},owner:"gh:b"}),{
    enabled:true, owner:async () => "gh:a", send:async call => {
      assert.equal(call.owner,"gh:a"); assert.deepEqual(call.body,input);
      return Response.json({items:[{...input, id:"1".repeat(32), rows:[1]}],limit:3});
    }
  });
  const {items} = await res.json();
  assert.deepEqual(items[0].query,query);
  assert.ok(!("rows" in items[0]));
});
test("refuses a signed-out visitor and invalid identifiers", async () => {
  const deps = {enabled:true,owner:async () => undefined,send:async () => Response.json({})};
  assert.equal((await projectsPost(req({action:"list"}),deps)).status,401);
  assert.equal((await projectsPost(req({action:"delete",id:"../"}),{...deps,owner:async () => "gh:a"})).status,400);
});
