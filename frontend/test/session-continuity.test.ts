import assert from "node:assert/strict";
import test from "node:test";
import { openSession } from "./bookmarkSignIn.ts";

test("membership withdrawal invalidates six independent sessions without affecting another member", async () => {
  const id = 89123456;
  const login = "trial-sessions";
  const sessions = await Promise.all(Array.from({ length: 6 }, () => openSession(id, login)));
  const control = await openSession(id + 1, "trial-control");
  const membership = sessions[0].directory.membership;
  for (const session of sessions) session.directory.membership = membership;
  const readAll = () => Promise.all(sessions.map(session => session.read()));
  const before = await readAll();
  assert.ok(before.every(value => value?.isOrgMember && value.user.id === before[0].user.id));
  const other = await control.read();
  assert.ok(other.isOrgMember && other.user.id !== before[0].user.id);

  membership.state = "pending";
  assert.deepEqual(await readAll(), Array(6).fill(null));
  membership.state = "active";
  assert.deepEqual(await readAll(), Array(6).fill(null));
  assert.equal((await control.read()).user.id, other.user.id);
  const reenrolled = await openSession(id, login);
  assert.equal((await reenrolled.read()).user.id, before[0].user.id);
});

test("unavailable or stale enrollment cannot renew an idle session", async () => {
  let generation: unknown = "1".repeat(32);
  const read = async () => {
    if (generation instanceof Error) throw generation;
    return generation;
  };
  for (const next of [undefined, "invalid", "2".repeat(32), new Error("unavailable")]) {
    generation = "1".repeat(32);
    const session = await openSession(123, "trial-member", true, read);
    assert.equal((await session.read()).isOrgMember, true);
    generation = next;
    assert.equal(await session.read(), null);
  }
});
