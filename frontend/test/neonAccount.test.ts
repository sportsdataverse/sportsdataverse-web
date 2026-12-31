import { fixtureIntake } from "../lib/neon/intake.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { syntheticAccounts } from "../lib/neon/account.ts";
import { closeStagingStore } from "../lib/neon/selection.ts";

const accounts = syntheticAccounts();
const address = () => "fixture-" + randomUUID().replaceAll("-", "") + "@example.invalid";

test("reject non-fixtures before calling the account service", async () => {
  assert.throws(() => accounts.start("other@example.invalid"));
  assert.throws(() => accounts.exchange("not-a-proof"));
  assert.throws(() => accounts.revoke("test", "../other"));
  await assert.rejects(accounts.me("not-a-session"));
  const port = process.env.SDV_NEON_ACCOUNT_PORT;
  try {
    process.env.SDV_NEON_ACCOUNT_PORT = "443/redirect";
    await assert.rejects(accounts.start(address()), /runner/);
  } finally {
    if (port === undefined) delete process.env.SDV_NEON_ACCOUNT_PORT;
    else process.env.SDV_NEON_ACCOUNT_PORT = port;
  }
});

// The synthetic mail sink writes proofs through a private pipe to this process.
// No password, proof, session, or API token belongs in test output or argv.
test("loopback account lifecycle against isolated services", {
  skip: process.env.SDV_NEON_ACCOUNT_PIPE !== "synthetic",
  timeout: 60000,
}, async () => {
  const inbox = createInterface({ input: process.stdin });
  const messages = inbox[Symbol.asyncIterator]();
  async function login(mailbox: string, recovery = false) {
    await accounts.start(mailbox, recovery);
    const next = await messages.next();
    if (next.done) throw new Error("Missing synthetic proof");
    const { session } = await accounts.exchange(next.value);
    await assert.rejects(accounts.exchange(next.value));
    return session;
  }
  try {
    const [mailbox, second] = (process.env.SDV_NEON_MAILBOXES ?? "").split(",");
    const token = await login(mailbox);
    const other = await login(second);
    const { actor } = await accounts.me(token);
    const issued = await accounts.issue(token);
    assert.equal((await accounts.me(token)).keys.length, 1);
    await assert.rejects(accounts.rotate(other, issued.id));
    const rotated = await accounts.rotate(token, issued.id);
    await accounts.revoke(token, rotated.id);
    const id = await accounts.save(token, {
      name: "Fixture", tag: "fixture", assets: ["fixture"], sql: "select 1",
    });
    const answers = {
      role: "developer", languages: ["R"], sports: ["CFB"], discoveredVia: "twitter",
      updatesVia: ["github", "email"], newsChannel: "email",
    };
    const submit = (credential: string, body: object) => fixtureIntake(new Request("https://example.invalid", {
      method: "POST", headers: { Authorization: "Bearer " + credential }, body: JSON.stringify(body),
    }), "survey");
    assert.equal((await submit(token, { actor, answers }))?.status, 400);
    assert.equal((await submit(token, { answers }))?.status, 201);
    assert.equal(await accounts.remove(other, id), false);
    assert.equal((await accounts.list(other)).length, 0);
    await accounts.issue(token);
    const reset = await login(mailbox, true);
    await assert.rejects(accounts.list(token));
    assert.equal((await submit(token, { answers }))?.status, 403);
    assert.equal((await accounts.me(reset)).keys.length, 0);
    assert.equal((await accounts.list(reset))[0].owner, actor);
    assert.equal(await accounts.remove(reset, id), true);
    await accounts.logout(reset);
    await assert.rejects(accounts.me(reset));
    await accounts.logout(other);
  } finally {
    inbox.close();
    await closeStagingStore();
  }
});
