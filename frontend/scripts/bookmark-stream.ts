/** Two stores in a disposable local PostgreSQL instance. No web entry point. */
import type { PoolClient } from "pg";
import { z } from "zod";
import { localPool, mappedId, saved } from "./bookmark-copy.ts";

const source = z.string().regex(/^source-[a-f0-9]{24}$/);
const id = z.string().regex(/^[a-f0-9]{24}$/);
const legacy = saved.extend({ owner: source });
const mutation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("put"), row: legacy }).strict(),
  z.object({ op: z.enum(["delete", "expire"]), row: z.object({ owner: source, _id: id }).strict() }).strict(),
  z.object({ op: z.literal("erase"), row: z.object({ owner: source }).strict() }).strict(),
]);
type Action = z.infer<typeof mutation>;
type Side = "seed" | "copy" | "target" | "returned";
type Control = {
  phase: Side | "frozen"; expected: number; copied: number; last_id: string;
  applied: number; newest: number;
};
function requireMatch(ok: boolean): asserts ok {
  if (!ok) throw new Error("Rehearsal held");
}

export function originalId(value: string) {
  requireMatch(/^00000000-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value));
  return value.slice(9).replaceAll("-", "");
}

export async function locked<T>(work: (c: PoolClient, state: Control) => Promise<T>, peer = false) {
  const custody = process.env.BOOKMARK_TRIAL_RELAY === "custody";
  const pool = localPool(custody ? "bookmark_custodian" : "bookmark_trial", peer);
  try {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL lock_timeout = '1s'");
      const result = await c.query<Control>("SELECT * FROM trial.control WHERE singleton FOR UPDATE");
      const value = await work(c, result.rows[0]);
      await c.query("COMMIT");
      return value;
    } finally {
      c.release(true);
    }
  } catch {
    throw new Error("Bookmark stream held");
  } finally {
    await pool.end();
  }
}

async function apply(c: PoolClient, event: Action, target: boolean) {
  const owner = event.row.owner;
  const { rows: [binding] } = await c.query<{actor: string; erased: boolean}>(
    "SELECT actor,erased FROM trial.owners WHERE legacy=$1 AND verified", [owner]);
  // While catching up, an earlier event may precede a later source tombstone.
  // Each receiving store enforces erasure in its own commit order.
  requireMatch(!!binding && (target || !binding.erased));
  const actor = binding.actor;
  if (target) await c.query("SELECT set_config('sdv.actor',$1,true)", [actor]);
  if (event.op === "erase") {
    if (target) {
      await c.query("SELECT sdv_site.erase_member()");
    } else {
      await c.query("UPDATE trial.owners SET erased=true WHERE legacy=$1", [owner]);
      await c.query("DELETE FROM trial.legacy WHERE owner=$1", [owner]);
    }
    return;
  }
  const old = event.row._id, uuid = mappedId(old);
  if (event.op !== "put") {
    const result = target
      ? await c.query("DELETE FROM sdv_site.bookmarks WHERE actor=$1 AND id=$2", [actor, uuid])
      : await c.query("DELETE FROM trial.legacy WHERE owner=$1 AND id=$2", [owner, old]);
    requireMatch(result.rowCount === 1);
    return;
  }
  const { name, tag, assets, sql, created_at } = event.row;
  const result = target
    ? await c.query(
      `INSERT INTO sdv_site.bookmarks(id,actor,name,tag,assets,query_text,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name,tag=excluded.tag,assets=excluded.assets,
        query_text=excluded.query_text,created_at=excluded.created_at
       WHERE sdv_site.bookmarks.actor=excluded.actor`,
      [uuid, actor, name, tag, assets, sql, created_at])
    : await c.query(
      `INSERT INTO trial.legacy VALUES ($1,$2,$3)
       ON CONFLICT(id) DO UPDATE SET doc=excluded.doc WHERE trial.legacy.owner=excluded.owner`,
      [old, owner, event.row]);
  requireMatch(result.rowCount === 1);
}

// A separate receiver must rebuild its own removed-ID set, including owners
// with no remaining bookmarks. Revalidate the serialized journal on receipt.
export async function recordMutation(c: PoolClient, input: unknown, target: boolean) {
  const event = mutation.parse(input);
  if (event.op === "put") {
    requireMatch(!(await c.query("SELECT FROM trial.removed WHERE id=$1", [event.row._id])).rowCount);
  } else if (event.op === "erase") {
    // Remember IDs even when erasure removes a whole actor.
    if (target) {
      await c.query(`INSERT INTO trial.removed SELECT substr(replace(id::text,'-',''),9)
        FROM sdv_site.bookmarks JOIN trial.owners USING(actor) WHERE legacy=$1`, [event.row.owner]);
    } else {
      await c.query("INSERT INTO trial.removed SELECT id FROM trial.legacy WHERE owner=$1", [event.row.owner]);
    }
  } else {
    await c.query("INSERT INTO trial.removed VALUES ($1)", [event.row._id]);
  }
  await apply(c, event, target);
}

// Mutations, writer phase and append position commit together. Failed writes
// leave no holes. Only fixture owners from the pre-verified roster can resolve.
export function writeBatch(side: Side, inputs: Action[], peer = false) {
  return locked(async (c, state) => {
    requireMatch(state.phase !== "frozen" && state.phase === side && inputs.length > 0 && inputs.length <= 100);
    for (const event of z.array(mutation).parse(inputs)) {
      if (side === "seed") {
        requireMatch(event.op === "put");
        requireMatch(!(await c.query("SELECT FROM trial.legacy WHERE id=$1", [event.row._id])).rowCount);
      }
      await recordMutation(c, event, side === "target");
      if (side === "copy" || side === "target") {
        await c.query("INSERT INTO trial.events VALUES ($1,$2,$3)", [++state.newest, side, event]);
      }
    }
    await c.query("UPDATE trial.control SET newest=$1", [state.newest]);
    return { accepted: inputs.length };
  }, peer);
}

export function beginSnapshot(expected: number) {
  return locked(async (c, state) => {
    requireMatch(state.phase === "seed" && Number.isSafeInteger(expected) && expected > 0);
    const copied = await c.query("INSERT INTO trial.snapshot SELECT * FROM trial.legacy");
    requireMatch(copied.rowCount === expected);
    await c.query("UPDATE trial.control SET phase='copy',expected=$1", [expected]);
  });
}

// Bound the reader by row count. The frozen snapshot and unconsumed tail
// reside in the database. Release payloads atomically with their checkpoint.
export function advance(limit = 100) {
  return locked(async (c, state) => {
    requireMatch(Number.isInteger(limit) && limit >= 1 && limit <= 100);
    requireMatch(state.phase === "copy" || state.phase === "frozen");
    const forward = state.phase === "copy";
    if (state.copied < state.expected) {
      requireMatch(forward);
      const { rows } = await c.query(
        "SELECT id,owner,doc FROM trial.snapshot WHERE id>$1 ORDER BY id LIMIT $2", [state.last_id, limit]);
      requireMatch(rows.length === Math.min(limit, state.expected - state.copied));
      for (const row of rows) {
        const doc = legacy.parse(row.doc);
        requireMatch(doc._id === row.id && doc.owner === row.owner && doc._id > state.last_id);
        await apply(c, { op: "put", row: doc }, true);
        state.last_id = doc._id;
        state.copied++;
      }
      await c.query("DELETE FROM trial.snapshot WHERE id<=$1", [state.last_id]);
      await c.query("UPDATE trial.control SET copied=$1,last_id=$2", [state.copied, state.last_id]);
    } else {
      const { rows } = await c.query("SELECT * FROM trial.events ORDER BY seq LIMIT $1", [limit]);
      requireMatch(rows.length === Math.min(limit, state.newest - state.applied));
      for (const row of rows) {
        requireMatch(row.seq === ++state.applied && row.side === (forward ? "copy" : "target"));
        await apply(c, mutation.parse(row.event), forward);
      }
      await c.query("DELETE FROM trial.events WHERE seq<=$1", [state.applied]);
      await c.query("UPDATE trial.control SET applied=$1", [state.applied]);
    }
    return { copied: state.copied, applied: state.applied, pending: state.expected - state.copied + state.newest - state.applied };
  });
}

export function handoff(next: "target" | "frozen" | "returned") {
  return locked(async (c, state) => {
    requireMatch(next === "target" || next === "frozen" || next === "returned");
    if (next === "frozen") {
      requireMatch(state.phase === "target");
    } else {
      requireMatch(next === "target" ? state.phase === "copy" : state.phase === "frozen");
      requireMatch(state.copied === state.expected && state.applied === state.newest);
      const difference = await c.query(`
        SELECT EXISTS(SELECT FROM trial.snapshot) OR EXISTS(SELECT FROM trial.events)
          OR EXISTS((TABLE trial.mapped EXCEPT TABLE sdv_site.bookmarks)
             UNION ALL (TABLE sdv_site.bookmarks EXCEPT TABLE trial.mapped))
          OR EXISTS((SELECT actor FROM trial.owners WHERE erased EXCEPT SELECT actor FROM sdv_site.members WHERE erased)
             UNION ALL (SELECT actor FROM sdv_site.members WHERE erased EXCEPT SELECT actor FROM trial.owners WHERE erased))
          AS drift`);
      requireMatch(difference.rows[0].drift === false);
    }
    await c.query("UPDATE trial.control SET phase=$1", [next]);
    return { rehearsal: next, trafficAuthorized: false };
  });
}
