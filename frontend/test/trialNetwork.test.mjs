import assert from "node:assert/strict";
import test from "node:test";
import { trialNetwork } from "../scripts/trial-network.mjs";

const suffix = ".trial8.mongodb.net";
const dev = { target: "development", host: "sdv-web-development" + suffix, users: 1, rules: ["192.0.2.1/32"] };
const preview = { target: "preview", host: "sdv-web-preview" + suffix, users: 0, rules: [] };
const records = [1,2,3].map(n => ({ name: "db-" + n + suffix, port: 27017 }));
const hold = { result: "inconclusive", trafficAuthorized: false };

test("only check listed trial members, never infer permission to route traffic", async () => {
  for (const [input, outcome, result] of [[dev,"connected","verified-tls"],[preview,"peer-alert","empty-rules-and-peer-alerts"]]) {
    const checked = [];
    const report = await trialNetwork(input, () => records, host => { checked.push(host); return outcome; });
    assert.deepEqual(checked, records.map(r => r.name));
    assert.deepEqual(report, { result, members: 3, trafficAuthorized: false });
    assert.deepEqual(await trialNetwork(input, () => records, h => h === records[1].name ? "unknown" : outcome), hold);
  }
  assert.deepEqual(await trialNetwork(preview, () => records, () => "connected"), hold);
  assert.deepEqual(await trialNetwork(dev, () => { throw Error("private"); }), hold);
});

test("reject wrong targets, unexpected accounts, broad rules and incomplete or redirected records before connecting", async () => {
  let probes = 0;
  const probe = () => { probes++; return "connected"; };
  for (const input of [{...dev, target:"production"}, {...dev, host:preview.host}, {...dev, users:2},
    {...dev, rules:["0.0.0.0/0"]}, {...preview, users:1}, {...preview, rules:dev.rules}]) {
    assert.deepEqual(await trialNetwork(input, () => records, probe), hold);
  }
  for (const first of [records[1], {...records[0], port:443}, {...records[0], name:"bad.mongodb.net"}]) {
    assert.deepEqual(await trialNetwork(dev, () => [first, ...records.slice(1)], probe), hold);
  }
  assert.equal(probes, 0);
});
