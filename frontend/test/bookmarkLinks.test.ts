import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { publicId, storageId } from "../lib/neon/bookmarkLinks.ts";
import { siteStore } from "../lib/neon/site.ts";
import { copyBatch, localPool, mappedId } from "../scripts/bookmark-copy.ts";
import { enrollFixture, githubFixture } from "../scripts/bookmark-auth.ts";
import { signIn } from "./bookmarkSignIn.ts";

const oid = (i: number) => i.toString(16).padStart(24, "0");
const identity = (i: number) => ({
  login: "source-" + oid(i),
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
  const profile = { id: 1, login: a.login };
  for (const invalid of [
    { ...account, provider: "google" }, { ...account, type: "credentials" },
    { ...account, providerAccountId: "01" }, { ...account, providerAccountId: "2" },
  ]) assert.equal(githubFixture(invalid, profile, true), null);
  for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", null]) {
    assert.equal(githubFixture({ ...account, providerAccountId: String(id) }, { ...profile, id }, true), null);
  }
  assert.equal(githubFixture(account, undefined, true), null);
  assert.equal(githubFixture(account, { ...profile, login: "ordinary" }, true), null);
  assert.equal(await signIn(1, a.login, false), null);
  const { expires, ...principal } = await signIn(1, a.login);
  assert.ok(Date.parse(expires) > Date.now());
  assert.deepEqual(principal, member(a));
  assert.equal((await signIn(1, b.login)).user.id, a.subject);
  assert.equal((await signIn(2, a.login)).user.id, b.subject);
});

// Inject just the server session and local pool. Exercise the real membership
// guard, route handlers, bookmark repository, and restricted database role.
const member = ({ login, subject }: typeof a) => ({
  login, provider: "github", user: { id: subject }, isOrgMember: true,
});
let session = member(a);
let store: ReturnType<typeof siteStore>;
export const auth = async () => session;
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
  const alice = await signIn(1, a.login);
  const bob = await signIn(2, b.login);
  const reused = await signIn(2, a.login);
  await assert.rejects(enrollFixture(reused, a), /Unverified/);
  await assert.rejects(enrollFixture(reused, b), /Unverified/);
  await assert.rejects(enrollFixture(alice, { ...a, actor: identity(3).actor }), /Unavailable/);
  await assert.rejects(enrollFixture({ ...alice, expires: "invalid" }, a), /Unverified/);
  await assert.rejects(enrollFixture({ ...alice, expires: new Date(0).toISOString() }, a), /Unverified/);
  await admin.query("INSERT INTO sdv_site.members(actor,erased) VALUES ($1,true)", [identity(3).actor]);
  await assert.rejects(enrollFixture(alice, { ...a, actor: identity(3).actor }), /Unavailable/);
  await enrollFixture(alice, a);
  await enrollFixture(bob, b);
  await assert.rejects(enrollFixture(alice, a), /Unavailable/);
  await assert.rejects(client.query("SELECT * FROM sdv_site.bookmark_owners"), { code: "42501" });
  await assert.rejects(admin.query("INSERT INTO sdv_site.bookmark_owners VALUES ($1,$2,$3,true)",
    [identity(3).subject, a.login, b.actor]), { code: "23505" });

  // Revocation cannot change the binding during a transaction that uses it.
  const lease = await client.connect();
  const adminLease = await admin.connect();
  try {
    await lease.query("BEGIN");
    await lease.query("SELECT sdv_site.bookmark_actor($1,$2)", [a.subject, a.login]);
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
  session = await signIn(1, renamed);
  assert.equal((await GET()).status, 403);
  await admin.query("UPDATE sdv_site.bookmark_owners SET login=$1, verified=false WHERE subject=$2", [renamed,a.subject]);
  assert.equal((await GET()).status, 403);
  await admin.query("UPDATE sdv_site.bookmark_owners SET verified=true WHERE subject=$1", [a.subject]);
  assert.equal((await list())[0].owner, renamed);
  assert.equal(await remove(id), 200);
  session = alice;
  assert.equal((await GET()).status, 403);
  session = await signIn(1, renamed);
  await store.erase(a.actor);
  await assert.rejects(enrollFixture(await signIn(1, renamed), { ...a, login: renamed }), /Unavailable/);
  assert.equal((await post()).status, 403);
  assert.equal((await GET()).status, 403);
  assert.equal(await remove(oid(1)), 403);
  assert.equal((await admin.query("SELECT FROM sdv_site.bookmarks")).rowCount, 0);
  // Database failures remain generic and never fall back to a Mongo read.
  session = bob;
  await admin.query("REVOKE EXECUTE ON FUNCTION sdv_site.bookmark_actor(text,text) FROM sdv_site_client");
  try {
    const failed = await GET();
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { message: "Database error", success: false });
  } finally {
    await admin.query("GRANT EXECUTE ON FUNCTION sdv_site.bookmark_actor(text,text) TO sdv_site_client");
  }
});
