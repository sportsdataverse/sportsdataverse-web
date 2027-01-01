import { sandboxQuote, startCheckout, updateCheckout } from "../lib/checkoutRehearsal.ts";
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
    const drill = process.env.SDV_CHECKOUT_DRILL;
    if (drill) {
      const port = process.env.SDV_NEON_ACCOUNT_PORT;
      if (!port || !/^[1-9][0-9]{3,4}$/.test(port) || +port > 65535 || +port < 1024)
        throw new Error("Invalid fixture port");
      const checkout = (session: string, terms: string) => fetch("http://127.0.0.1:" + port + "/fixture/checkout", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
        headers: { "X-Fixture": drill, "X-Fixture-Terms": terms, Authorization: "Bearer " + session },
      });
      const quote = sandboxQuote("scale");
      const pending = updateCheckout(updateCheckout(startCheckout("scale", quote), "submit"), "return");
      assert.equal(pending.entitled, false);
      assert.equal((await checkout("invalid", "v1")).status, 401);
      assert.equal((await checkout(other, "v1")).status, 403);
      assert.equal((await checkout(token, "")).status, 409);
      assert.equal((await accounts.me(token)).tier, "free");
      const result = await checkout(token, "v1");
      assert.equal(result.status, 200);
      const { accepted, ...receipt } = await result.json();
      assert.ok(Number.isSafeInteger(accepted) && Math.abs(accepted - Date.now() / 1000) < 30);
      assert.deepEqual(receipt, { mode: "synthetic", version: "v1", plan: quote.plan,
        amount: quote.unit_amount, currency: quote.currency, interval: quote.recurring.interval,
        tax: quote.tax_behavior });
      const paid = updateCheckout(pending, "paid");
      const upgrade = updateCheckout(updateCheckout(startCheckout("team"), "submit"), "failed");
      assert.equal(paid.entitled, true);
      assert.equal(upgrade.entitled, false);
      assert.equal((await checkout(token, "v1")).status, 409);
      assert.equal((await accounts.me(token)).tier, "scale");
      assert.equal((await accounts.me(other)).tier, "free");
      const usage = await fetch("http://127.0.0.1:" + port + "/synthetic/me/usage", {
        redirect: "error", signal: AbortSignal.timeout(8000), headers: { Authorization: "Bearer " + issued.token },
      });
      assert.equal(usage.status, 200);
      assert.deepEqual(await usage.json(), { tier: "scale", quota: 300000, rpm: 450, used: 0 });
    }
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
    if (process.env.SDV_ERASURE_DRILL) {
      const session = await login(mailbox);
      const activeKey = await accounts.issue(session);
      const bookmark = { name: "Fixture", tag: "fixture", assets: ["fixture"], sql: "select 1" };
      await accounts.save(session, bookmark);
      const sibling = await accounts.save(other, bookmark);
      // Arm an outstanding sign-in link before erasure.
      await accounts.start(mailbox);
      const proof = await messages.next();
      if (proof.done) throw new Error("Missing synthetic proof");
      const port = process.env.SDV_NEON_ACCOUNT_PORT;
      if (!port || !/^[1-9][0-9]{3,4}$/.test(port) || +port > 65535 || +port < 1024)
        throw new Error("Invalid fixture port");
      const base = "http://127.0.0.1:" + port;
      const status = async (path: string, init: RequestInit) => {
        const reply = await fetch(base + "/synthetic/" + path, {
          ...init, redirect: "error", signal: AbortSignal.timeout(8000),
        });
        await reply.body?.cancel();
        return reply.status;
      };
      const bearer = (token: string) => ({ headers: { Authorization: "Bearer " + token } });
      assert.equal(await status("me/usage", bearer(activeKey.token)), 200);
      for (const expected of [202, 204, 204]) {
        const reply: Response = await fetch(base + "/fixture/erase", {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
          headers: { "X-Fixture": process.env.SDV_ERASURE_DRILL },
        });
        assert.equal(reply.status, expected);
        assert.equal(await status("me/profile", bearer(session)), 401);
        assert.equal(await status("me/usage", bearer(activeKey.token)), 401);
        assert.equal(await status("auth/exchange", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ proof: proof.value }),
        }), 401);
        assert.equal((await accounts.list(other))[0]?._id, sibling);
      }
    }
    await accounts.logout(other);
  } finally {
    inbox.close();
    await closeStagingStore();
  }
});
