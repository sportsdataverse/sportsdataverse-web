import assert from "node:assert/strict";
import test from "node:test";
import { observeRetirement } from "../scripts/retirement.mjs";

const ok = async () => true;
const failure = (code, message = "redacted") => async () => {
  throw Object.assign(new Error(message), { code });
};

test("requires independent probes and a working baseline", async () => {
  await assert.rejects(observeRetirement({ retained: ok, fresh: ok, replacement: ok }));
  for (const retained of [failure(18), async () => undefined, async () => false]) {
    await assert.rejects(observeRetirement({ retained, fresh: ok, replacement: async () => true }));
  }
});

test("reconnect denial alone cannot establish retirement", async () => {
  let existing = ok, reconnect = ok, control = ok;
  const check = await observeRetirement({
    retained: () => existing(), fresh: () => reconnect(), replacement: () => control(),
  });
  reconnect = failure(18);
  assert.equal((await check()).denied, false);
  existing = failure(13);
  assert.equal((await check()).denied, true);
  for (const code of [13, 8000, "ECONNRESET", "ETIMEDOUT", undefined]) {
    reconnect = failure(code);
    assert.equal((await check()).denied, false);
    assert.ok(!JSON.stringify(await check()).includes("redacted"));
  }
  reconnect = failure(8000, "bad auth : Authentication failed.");
  assert.equal((await check()).denied, true);
  existing = async () => {
    throw Object.assign(new Error("cannot find user fixture on reload"), { code: 8000, codeName: "AtlasError" });
  };
  assert.equal((await check()).denied, true);
  assert.ok(!JSON.stringify(await check()).includes("fixture"));
  control = failure(18);
  assert.equal((await check()).denied, false);
  control = ok;
  existing = failure("ECONNRESET");
  assert.equal((await check()).denied, false);
});

test("Atlas read denials count on retained sockets only and never expose the namespace", async () => {
  let existing = ok, reconnect = ok;
  const check = await observeRetirement({
    retained: () => existing(), fresh: () => reconnect(), replacement: ok,
  });
  const denied = (action, codeName = "AtlasError") => async () => {
    const message = "user is not allowed to do action [" + action + "] on [private.collection]";
    throw Object.assign(new Error(message), { code: 8000, codeName });
  };
  for (const action of ["find", "listIndexes"]) {
    existing = reconnect = denied(action);
    assert.equal((await check()).denied, false);
    reconnect = failure(18);
    const result = await check();
    assert.equal(result.denied, true);
    assert.ok(!JSON.stringify(result).includes("private"));
  }
  for (const other of [denied("insert"), denied("find", "Other"), failure(8000)]) {
    existing = other;
    assert.equal((await check()).existing, "unknown");
  }
});
