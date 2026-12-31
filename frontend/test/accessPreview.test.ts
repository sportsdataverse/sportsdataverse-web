import { test } from "node:test";
import assert from "node:assert/strict";
import { accessPreview, servicePairs } from "../lib/accessPreview.ts";
import { catalog } from "../lib/planCatalog.ts";
import { services } from "../lib/planFit.ts";

const active = catalog(null).map(t => ({ ...t, available: t.included, verified: true }));
const open = { workspace: true, catalog: true, queries: true, live: true, feed: true };
const rows = accessPreview(active, open);
const get = (label: string, data = rows) => data.find(a => a.label === label)!;
const feature = (label: string, name: string, data = rows) =>
  get(label, data).benefits.find(row => row.title === name)!;

test("distinguishes guests from accounts and checks each workspace service", () => {
  assert.equal(rows.length, 9);
  for (const row of rows) assert.equal(row.benefits.length, Object.keys(services).length);
  for (const row of rows.slice(0,2)) {
    assert.equal(row.limits, null);
    assert(row.benefits.every(b => b.state === "Outside plan"));
  }
  assert.equal(feature("Free", services.history).state, "Ready");
});

test("staged Scale includes historical queries but no live capabilities", () => {
  const t = get("Scale").limits!;
  assert.deepEqual([t.priceUsd,t.monthlyCalls,t.perMinute,t.maxRows,t.streams],[30,300000,450,15000,0]);
  assert.equal(feature("Developer",services.graphql).state, "Outside plan");
  assert.equal(feature("Scale",services.graphql).reason, "Staged only");
  const preview = accessPreview([...active, { ...t, verified: true, available: t.included }],open);
  assert.equal(feature("Scale",services.graphql,preview).state, "Ready");
  for (const s of [services.live,services.feed,services.subscription]) {
    assert.equal(feature("Scale",s,preview).state, "Outside plan");
    assert.equal(feature("Live",s).state, "Ready");
    assert.equal(feature("Enterprise",s).state, "Ready");
  }
});

test("a missing or unverified catalog never promises access", () => {
  for (const data of [accessPreview([],open), accessPreview(catalog(null),open), accessPreview(active,{...open,catalog:false})])
    assert(data.every(row => !row.verified && row.benefits.every(b => b.state !== "Ready")));
});

test("distinguishes workspace, dataset, catalog, feed and GraphQL holds", () => {
  const closed = accessPreview(active,{...open,workspace:false});
  assert.equal(feature("Developer",services.history,closed).reason,"Workspace closed");
  const sample = accessPreview(active.map(t => ({...t,available:[],bulkExport:false})),{...open,feed:false,live:false});
  assert.equal(feature("Live",services.export,sample).reason,"Missing from current catalog");
  assert.equal(feature("Live",services.player_projections,sample).reason,"Dataset unavailable");
  assert.equal(feature("Live",services.feed,sample).reason,"Replay only");
  assert.equal(feature("Live",services.subscription,sample).reason,"Subscriptions off");
  assert.equal(feature("Live",services.graphql,accessPreview(active,{...open,queries:false})).reason,"Workbench off");
});

test("filters partition all plans and show changed reasons", () => {
  for (const a of rows) for (const b of rows) {
    const count = (f:string) => servicePairs(a.benefits,b.benefits,f).length;
    assert.equal(count("Ready")+count("Unavailable"),9);
    assert.equal(count("Held")+count("Outside plan"),count("Unavailable"));
    assert.equal(count("Differences"),servicePairs(b.benefits,a.benefits,"Differences").length);
    if (a === b) assert.equal(count("Differences"),0);
  }
});
