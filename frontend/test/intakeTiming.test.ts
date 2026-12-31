import { test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { fakeDb } from "./fakeDb.ts";
import { finishIntake, matchIntakeReads } from "../lib/intakeTiming.ts";
import { handleJoin, handleSurvey } from "../lib/join.ts";

const email = "person@b.co";
const identity = { name: "Pat Doe", location: { country: "US", region: "TX" } };
const survey = {
  role: "developer", languages: ["R"], sports: ["CFB"], discoveredVia: "twitter",
  updatesVia: ["github"], newsChannel: "email", packages_r: ["cfbfastR"], dataTypes: ["pbp"], following: "yes",
};
const join = { ...survey, wants_discord: "yes", wants_package: "no", wants_stickers: "no", wants_newsletter: "yes" };

for (const [name, handler, body] of [
  ["newsletter", handleJoin, { email }],
  ["reserved", handleJoin, { email: "person@example.com" }],
  ["full join", handleJoin, { email, identity, answers: join }],
  ["survey", handleSurvey, { email, identity, answers: survey }],
] as const) {
  test(name + " pending removal mirrors public round trips without writes or sends", async () => {
    const fresh = fakeDb();
    const options = { tokenSecret: "test", resendFrom: "test", defer: () => {} };
    const expected = await handler(body, "1", { db: fresh.db, ...options });
    assert.equal(expected.status, 200);
    const writes = fresh.db.writes("people") + fresh.db.writes("responses");
    assert.ok(writes > 0);

    const { db, dump } = fakeDb();
    const _id = new ObjectId();
    const original = { _id, email: body.email, deletionPending: true };
    dump("people").push({ ...original });
    const reads: unknown[] = [];
    const collection = db.collection.bind(db);
    Object.assign(db, {
      collection(name: string) {
        const c = collection(name);
        if (name !== "people") return c;
        const findOne = c.findOne.bind(c);
        return Object.assign(c, {
          findOne(filter: { _id?: ObjectId }, options?: unknown) {
            if (filter._id) reads.push({ filter, options });
            return findOne(filter);
          },
        });
      },
    });
    let calls = 0;
    const result = await handler(body, "1", {
      db, ...options, defer: () => { calls++; },
      fetchImpl: async () => { calls++; throw new Error("unexpected send"); },
    });
    assert.deepEqual(result, expected);
    assert.equal(calls, 0);
    assert.deepEqual(reads, Array(writes).fill({
      filter: { _id }, options: { projection: { _id: 1 }, maxTimeMS: 250 },
    }));
    assert.deepEqual(dump("people"), [original]);
    for (const name of ["people", "responses", "packages", "sticker_requests"]) assert.equal(db.writes(name), 0);
  });
}

test("a failed padding read cannot turn an acknowledgement into a removal-specific error", async () => {
  const { db, failNextReadWith } = fakeDb();
  failNextReadWith({ code: 50 });
  await matchIntakeReads(db, new ObjectId(), 3);
  assert.equal(db.writes("people"), 0);
});

test("only accepted intake requests wait for the remaining response floor", async t => {
  t.mock.method(performance, "now", () => 1000);
  const sleep = t.mock.method(globalThis, "setTimeout", (resolve: () => void) => resolve());
  await finishIntake(900, 400);
  await finishIntake(900, 429);
  await finishIntake(600, 200);
  assert.equal(sleep.mock.callCount(), 0);
  await finishIntake(900, 200);
  assert.equal(sleep.mock.callCount(), 1);
  assert.equal(sleep.mock.calls[0].arguments[1], 200);
});
