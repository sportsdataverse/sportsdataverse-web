import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { bookmarkRoute } from "../scripts/private-bookmarks.mjs";
import { registerHooks } from "node:module";
import test from "node:test";
import { publicId, storageId } from "../lib/neon/bookmarkLinks.ts";
import { siteStore } from "../lib/neon/site.ts";
import { copyBatch, localPool, mappedId } from "../scripts/bookmark-copy.ts";
import { enrollFixture, fixtureAlias, githubFixture, refreshFixture } from "../scripts/bookmark-auth.ts";
import { openSession, signIn } from "./bookmarkSignIn.ts";

const oid = (i: number) => i.toString(16).padStart(24, "0");
const handle = (i: number) => "trial-contributor-" + i;
const identity = (i: number) => ({
  login: fixtureAlias(handle(i)),
  subject: "subject-" + i.toString(16).padStart(32, "0"),
  actor: "fixture-" + (100 + i).toString(16).padStart(32, "0"),
});
const a = identity(1), b = identity(2);
const input = { name: "Synthetic", tag: "example", assets: ["fixture"], sql: "select 1" };
const url = "https://example.invalid/api/platform/bookmarks";

test("legacy links have a canonical reversible UUID representation", () => {
  for (const id of [oid(0), oid(77), "f".repeat(24)]) {
    assert.equal(publicId(mappedId(id)), id);
    assert.equal(storageId(id.toUpperCase()), mappedId(id));
    assert.equal(storageId(mappedId(id)), mappedId(id));
  }
  const prior = "a1234567-aabb-4242-aa11-0123456789ab";
  assert.equal(publicId(prior), prior);
  assert.equal(storageId(prior), prior);
  for (const invalid of ["", oid(1) + " ", oid(0).slice(1), "Z".repeat(24), "undefined"]) {
    assert.equal(storageId(invalid), null);
  }
});

test("the verified provider account keeps the same subject across logins", async () => {
  const account = { provider: "github", type: "oauth", providerAccountId: "1" };
  const profile = { id: 1, login: handle(1) };
  for (const invalid of [
    { ...account, provider: "google" }, { ...account, type: "credentials" },
    { ...account, providerAccountId: "01" }, { ...account, providerAccountId: "2" },
  ]) assert.equal(githubFixture(invalid, profile, true), null);
  for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", null]) {
    assert.equal(githubFixture({ ...account, providerAccountId: String(id) }, { ...profile, id }, true), null);
  }
  assert.equal(githubFixture(account, undefined, true), null);
  for (const login of ["", 1, "user__name", "a--b", "user ", "-name", "a".repeat(40)]) {
    assert.equal(githubFixture(account, { ...profile, login }, true), null);
  }
  assert.equal(await signIn(1, handle(1), false), null);
  const { expires, ...principal } = await signIn(1, handle(1));
  assert.ok(Date.parse(expires) > Date.now());
  assert.deepEqual(principal, member(a));
  assert.equal((await signIn(1, handle(2))).user.id, a.subject);
  assert.equal((await signIn(2, handle(1))).user.id, b.subject);
});

test("encrypted sessions recheck the provider ID, handle and active organization each time", async () => {
  const id = 89765432;
  const original = "Trial-Account";
  for (const change of ["id", "login", "state", "organization", "unavailable"]) {
    const { directory, read } = await openSession(id, original);
    const before = await read();
    assert.ok(before.isOrgMember);
    assert.equal(before.login, fixtureAlias(original));
    assert.deepEqual(Object.keys(before).sort(), ["expires", "isOrgMember", "login", "provider", "user"]);
    directory.profile.login = original.toLowerCase();
    assert.equal((await read()).user.id, before.user.id);
    switch (change) {
      case "id": directory.profile.id++; break;
      case "login": directory.profile.login = "trial-renamed"; break;
      case "state": directory.membership.state = "pending"; break;
      case "organization": directory.membership.organization.login = "another-org"; break;
      case "unavailable": directory.available = false; break;
    }
    assert.equal(await read(), null, change);
    directory.available = true;
    directory.profile = { id, login: original };
    directory.membership = { state: "active", organization: { login: "sportsdataverse" } };
    assert.equal(await read(), null, "invalidated cookie must not silently reactivate");
  }
  const never = async (): Promise<never> => { throw new Error("Unavailable"); };
  assert.equal(await refreshFixture(member(a), undefined, never), null);
  assert.equal(await refreshFixture(undefined, "fixture", never), null);
});

// Inject just the server session and local pool. Exercise the real membership
// guard, route handlers, bookmark repository, and restricted database role.
const member = ({ login, subject }: typeof a) => ({
  login, provider: "github", user: { id: subject }, isOrgMember: true,
});
let session = member(a);
let store: ReturnType<typeof siteStore>;
let readCookie: (() => Promise<unknown>) | undefined;
export const auth = async () => readCookie ? readCookie() : session;
export const selectedStore = async () => store;

test("saved links through the authenticated handlers after a copy", {
  skip: process.env.BOOKMARK_LINKS_TRIAL !== "local",
}, async t => {
  const admin = localPool("bookmark_trial");
  const client = localPool("sdv_site_client");
  store = siteStore(client);
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === "@lib/auth" || name === "../neon/selection.ts") {
        return { shortCircuit: true, url: import.meta.url };
      }
      if (name === "@lib/mongodb") throw new Error("Mongo fallback forbidden");
      if (name.startsWith("@lib/")) return next(new URL("../" + name.slice(1) + ".ts", import.meta.url).href, context);
      return next(name === "next/server" ? "next/server.js" : name, context);
    },
  });
  t.after(async () => {
    hooks.deregister();
    await Promise.all([admin.end(), client.end()]);
  });
  const { GET, DELETE, POST } = await import("../app/api/platform/bookmarks/route.ts");
  const list = async (): Promise<{ _id: string; owner: string }[]> => {
    const response = await GET();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return (await response.json()).message;
  };
  const remove = async (id: string) => (await DELETE(new Request(url + "?id=" + id, { method: "DELETE" }))).status;
  const post = () => POST(new Request(url, {
    method: "POST",
    body: JSON.stringify({ ...input, owner: b.actor, _id: oid(999), subject: b.subject }),
  }));

  const source = Array.from({ length: 201 }, (_, i) => ({
    ...input, _id: oid(i + 1), owner: a.actor, created_at: "2026-01-01T00:00:00.000Z",
  }));
  assert.ok((await copyBatch(source, [], 201, 201)).complete);
  await admin.query("INSERT INTO sdv_site.members(actor) VALUES ($1)", [b.actor]);
  const former = await openSession(1, handle(1));
  assert.ok((await former.read()).isOrgMember);
  former.directory.membership.state = "pending";
  await assert.rejects(enrollFixture(former.read, a), /Unverified/);
  const first = await openSession(1, handle(1));
  const second = await openSession(2, handle(2));
  const replacement = await openSession(2, handle(1));
  const unbound = await first.read();

  const reused = await replacement.read();
  await assert.rejects(enrollFixture(replacement.read, a), /Unverified/);
  await assert.rejects(enrollFixture(replacement.read, b), /Unverified/);
  await assert.rejects(enrollFixture(first.read, { ...a, actor: identity(3).actor }), /Unavailable/);
  await assert.rejects(enrollFixture(async () => ({ ...unbound, expires: "invalid" }), a), /Unverified/);
  await assert.rejects(enrollFixture(async () => ({ ...unbound, expires: new Date(0).toISOString() }), a), /Unverified/);
  await admin.query("INSERT INTO sdv_site.members(actor,erased) VALUES ($1,true)", [identity(3).actor]);
  await assert.rejects(enrollFixture(first.read, { ...a, actor: identity(3).actor }), /Unavailable/);
  await enrollFixture(first.read, a);
  await enrollFixture(second.read, b);
  await assert.rejects(enrollFixture(first.read, a), /Unavailable/);
  await assert.rejects(client.query("SELECT * FROM sdv_site.bookmark_owners"), { code: "42501" });
  await assert.rejects(admin.query("INSERT INTO sdv_site.bookmark_owners VALUES ($1,$2,$3,true)",
    [identity(3).subject, a.login, b.actor]), { code: "23505" });

  const enrollment = async (subject: string) => {
    const result = await admin.query(
      `SELECT replace(o.generation::text,'-','') AS generation
       FROM sdv_site.bookmark_owners o JOIN sdv_site.members m USING(actor)
       WHERE o.subject=$1 AND o.verified AND NOT m.erased`, [subject]);
    return result.rows[0]?.generation;
  };
  const signInBound = async (id: number, login: string) =>
    (await openSession(id, login, true, enrollment)).read();
  session = unbound;
  assert.equal((await GET()).status, 403);
  const beforeWithdrawal = await signInBound(1, handle(1));
  const bob = await signInBound(2, handle(2));

  // Use a distinct login that can only call the bookmark ID projection.
  const password = randomBytes(32).toString("hex");
  await admin.query("CREATE ROLE sdv_route_reader LOGIN NOINHERIT PASSWORD '" + password + "'");
  await admin.query(await readFile(new URL("../scripts/private-bookmarks.sql", import.meta.url), "utf8"));
  const reader = new Pool({ host: "127.0.0.1", port: Number(process.env.BOOKMARK_TRIAL_PORT),
    database: "sdv_bookmark_trial", user: "sdv_route_reader", password,
    ssl: false, max: 1, connectionTimeoutMillis: 3000, statement_timeout: 3000 });
  t.after(() => reader.end());
  for (const sql of ["SELECT * FROM sdv_site.bookmarks", "SELECT sdv_site.erase_member()",
    "UPDATE sdv_site.private_lease SET issued=clock_timestamp()"]) {
    await assert.rejects(reader.query(sql), { code: "42501" });
  }
  const key = randomBytes(32).toString("hex");
  const gateway = bookmarkRoute(reader, { key, expires: Date.now() + 120000,
    subject: a.subject, login: a.login, generation: beforeWithdrawal.bookmarkGeneration });
  const privateRead = async (principal: typeof beforeWithdrawal) => {
    assert.ok(principal.isOrgMember && principal.bookmarkGeneration);
    return gateway(new Request("https://private.invalid/v1/sdv/bookmarks", {
      headers: { authorization: "Bearer " + key, "x-trial-login": principal.login,
        "x-trial-subject": principal.user.id, "x-trial-generation": principal.bookmarkGeneration },
    }));
  };
  assert.equal((await privateRead(beforeWithdrawal)).status, 403);
  await admin.query("INSERT INTO sdv_site.private_lease(principal,handle,enrollment) VALUES ($1,$2,$3)",
    [a.subject, a.login, beforeWithdrawal.bookmarkGeneration]);
  const other = await reader.query("SELECT sdv_site.private_bookmarks($1,$2,$3) AS result",
    [b.subject, b.login, bob.bookmarkGeneration]);
  assert.equal(other.rows[0].result, null);
  const visible = await privateRead(beforeWithdrawal);
  assert.equal(visible.status, 200);
  assert.deepEqual(await visible.json(), { ids: source.slice(0, 200).map(row => mappedId(row._id)) });
  assert.equal((await privateRead(bob)).status, 403);
  await admin.query("UPDATE sdv_site.private_lease SET issued=clock_timestamp()-interval '16 minutes'");
  assert.equal((await privateRead(beforeWithdrawal)).status, 403);
  await admin.query("UPDATE sdv_site.private_lease SET issued=clock_timestamp()");

  // Revocation cannot change the binding during a transaction that uses it.
  const lease = await client.connect();
  const adminLease = await admin.connect();
  try {
    await lease.query("BEGIN");
    const held = await lease.query("SELECT sdv_site.bookmark_actor($1,$2,$3) AS actor",
      [a.subject, a.login, beforeWithdrawal.bookmarkGeneration]);
    assert.equal(held.rows[0].actor, a.actor);
    await adminLease.query("BEGIN");
    await adminLease.query("SET LOCAL lock_timeout='100ms'");
    await assert.rejects(
      adminLease.query("UPDATE sdv_site.bookmark_owners SET verified=false WHERE subject=$1", [a.subject]),
      { code: "55P03" },
    );
  } finally {
    adminLease.release(true);
    lease.release(true);
  }

  // No reads occur while these browsers are away. A fresh enrollment
  // must not silently reactivate old cookies, even if membership is active again.
  const idle = await Promise.all(Array.from({ length: 3 }, () => openSession(1, handle(1), true, enrollment)));
  const unaffected = await openSession(2, handle(2), true, enrollment);
  for (const browser of idle) assert.equal((await browser.read()).user.id, a.subject);
  await admin.query("UPDATE sdv_site.bookmark_owners SET verified=false WHERE subject=$1", [a.subject]);
  await admin.query("UPDATE sdv_site.bookmark_owners SET verified=true WHERE subject=$1", [a.subject]);
  // The provider check completed before revocation, but the database
  // transaction starts after readmission. A stale authenticated result fails.
  session = beforeWithdrawal;
  assert.equal((await GET()).status, 403);
  assert.equal((await post()).status, 403);
  assert.equal(await remove(oid(1)), 403);
  const alice = await signInBound(1, handle(1));
  assert.notEqual(alice.bookmarkGeneration, beforeWithdrawal.bookmarkGeneration);
  assert.equal((await privateRead(beforeWithdrawal)).status, 403);
  assert.equal((await privateRead(alice)).status, 403);
  for (const browser of idle) {
    readCookie = browser.read;
    assert.equal((await GET()).status, 401);
    assert.equal((await post()).status, 401);
    assert.equal(await remove(oid(1)), 401);
  }
  assert.equal((await unaffected.read()).user.id, b.subject);
  readCookie = (await openSession(1, handle(1), true, enrollment)).read;
  assert.equal((await list())[0].owner, a.login);

  // Hold the result after the database transaction. The session can change
  // before the response, including a different valid member in the same browser.
  const originalList = store.listBookmarks;
  for (const next of ["withdraw", "switch", "reenroll", "unavailable"]) {
    const browser = await openSession(1, handle(1), true, enrollment);
    readCookie = browser.read;
    let finished = false;
    store.listBookmarks = async owner => {
      const result = await originalList(owner);
      assert.equal(result.length, 200);
      finished = true;
      if (next === "withdraw") browser.directory.membership.state = "pending";
      if (next === "switch") readCookie = async () => bob;
      if (next === "reenroll") readCookie = async () => ({ ...alice, bookmarkGeneration: "0".repeat(32) });
      if (next === "unavailable") browser.directory.available = false;
      return result;
    };
    try {
      const response = await GET();
      assert.ok(finished);
      assert.equal(response.status, next === "switch" || next === "reenroll" ? 403 : 401, next);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      const payload = await response.json();
      assert.equal(payload.success, false);
      assert.equal(typeof payload.message, "string");
      assert.deepEqual(Object.keys(payload).sort(), ["message", "success"]);
    } finally {
      store.listBookmarks = originalList;
      readCookie = undefined;
    }
  }

  // A valid cookie must lose access as soon as the provider's view changes.
  const active = await openSession(1, handle(1), true, enrollment);
  readCookie = active.read;
  assert.equal((await list())[0].owner, a.login);
  active.directory.membership.state = "pending";
  assert.equal((await GET()).status, 401);
  assert.equal(await remove(oid(1)), 401);
  assert.equal((await post()).status, 401);
  readCookie = undefined;
  session = { ...member(a), isOrgMember: false };
  assert.equal((await GET()).status, 401);
  assert.equal(await remove(oid(1)), 401);
  assert.equal((await post()).status, 401);
  for (const invalid of [
    reused, { ...member(a), provider: "other" },
    { ...member(a), user: { id: "" } }, member(identity(3)),
  ]) {
    session = invalid;
    assert.equal((await GET()).status, 403);
    assert.equal(await remove(oid(1)), 403);
    assert.equal((await post()).status, 403);
  }
  session = bob;
  assert.deepEqual(await list(), []);
  assert.equal(await remove(oid(1)), 404);
  assert.equal(await remove(mappedId(oid(1))), 404);

  session = alice;
  const saved = await list();
  assert.deepEqual(saved.map(x=>x._id),source.slice(0,200).map(x=>x._id));
  assert.ok(saved.every(x => x.owner === a.login));
  assert.equal(await remove("invalid"), 404);
  assert.equal(await remove(oid(11).toUpperCase()), 200);
  assert.equal(await remove(oid(11)), 404);
  assert.equal((await list()).at(-1)?._id, oid(201));
  const prior = "a1234567-aabb-4242-aa11-0123456789ab";
  await admin.query("SELECT set_config('sdv.actor',$1,false)", [a.actor]);
  await admin.query(
    "INSERT INTO sdv_site.bookmarks(id,actor,name,tag,assets,query_text) " +
      "VALUES($1,$2,'prior','fixture',ARRAY['fixture'],'select 1')", [prior, a.actor]);
  assert.equal((await list())[0]._id, prior);
  assert.equal(await remove(prior), 200);
  const issued = await post();
  assert.equal(issued.status, 201);
  const { id } = await issued.json();
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.notEqual(id, oid(999));
  assert.equal((await list())[0]._id, id);
  const check = await admin.query(
    "SELECT actor,created_at=date_trunc('milliseconds',created_at) AS precise " +
      "FROM sdv_site.bookmarks WHERE id=$1", [mappedId(id)]);
  assert.deepEqual(check.rows, [{ actor: a.actor, precise: true }]);
  session = bob;
  assert.deepEqual(await list(), []);
  assert.equal(await remove(id), 404);

  // A login change is never inferred. Reverify it using the same subject.
  const renamed = identity(4).login;
  session = await signIn(1, handle(4));
  assert.equal((await GET()).status, 403);
  await admin.query("UPDATE sdv_site.bookmark_owners SET login=$1, verified=false WHERE subject=$2", [renamed,a.subject]);
  assert.equal((await GET()).status, 403);
  await admin.query("UPDATE sdv_site.bookmark_owners SET verified=true WHERE subject=$1", [a.subject]);
  session = await signInBound(1, handle(4));
  assert.equal((await list())[0].owner, renamed);
  assert.equal(await remove(id), 200);
  session = alice;
  assert.equal((await GET()).status, 403);
  session = await signInBound(1, handle(4));
  await store.erase(a.actor);
  await assert.rejects(enrollFixture(() => signIn(1, handle(4)), { ...a, login: renamed }), /Unavailable/);
  assert.equal((await post()).status, 403);
  assert.equal((await GET()).status, 403);
  assert.equal(await remove(oid(1)), 403);
  assert.equal((await admin.query("SELECT FROM sdv_site.bookmarks")).rowCount, 0);
  // Database failures remain generic and never fall back to a Mongo read.
  session = bob;
  await admin.query("REVOKE EXECUTE ON FUNCTION sdv_site.bookmark_actor(text,text,text) FROM sdv_site_client");
  try {
    const failed = await GET();
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { message: "Database error", success: false });
  } finally {
    await admin.query("GRANT EXECUTE ON FUNCTION sdv_site.bookmark_actor(text,text,text) TO sdv_site_client");
  }
});
