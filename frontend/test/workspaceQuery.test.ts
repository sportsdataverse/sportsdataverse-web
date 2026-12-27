import test from "node:test";
import assert from "node:assert/strict";
import { ask, csv, curl, initialQuery, querySchema, queryString } from "../lib/workspaceQuery.ts";
import { datasetPath, workspacePost } from "../lib/workspace.ts";

const q = initialQuery("cfb","schedule");
test("football result and example share one validated query", async () => {
  const query = ask("Show 10 for 2025 by game_id", q)!;
  const suffix = "cfb/schedule?limit=10&season__eq=2025&order=-game_id";
  assert.equal(queryString(query), suffix);
  assert.equal(datasetPath({action:"query", ...query}), "/v1/me/workspace/query/" + suffix);
  assert.ok(curl(query).includes(suffix) && curl(query).includes("$SDV_API_KEY"));
  const data = [{game_id: 123, season: 2025}];
  const result = await workspacePost(new Request("https://example.org", {method:"POST", body: JSON.stringify({action:"query", ...query})}), {
    enabled:true, owner:async () => "gh:abc", send:async ({path}) => {
      assert.equal(path, "/v1/me/workspace/query/" + suffix);
      return Response.json({data});
    }
  });
  assert.equal(csv((await result.json()).data), '"game_id","season"\r\n"123","2025"');
});
test("invalid inputs and unsafe CSV cells", () => {
  for (const patch of [{limit:251},{column:"season"},{order:"../keys"},{table:"a/b"}]) {
    assert.equal(querySchema.safeParse({...q,...patch}).success, false);
  }
  assert.equal(ask("Top 2000 by pts",q), null);
  assert.equal(csv([{name:'=SUM(1,2)',points:-2}]), '"name","points"\r\n"\'=SUM(1,2)","-2"');
});
