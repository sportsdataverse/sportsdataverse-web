/** Local-only rehearsal. No hosted connection strings, website hooks, or query execution. */
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Pool } from "pg";
import { z } from "zod";
import { bookmarkSchema, type BookmarkDoc } from "../lib/platform/schemas.ts";
import { siteStore } from "../lib/neon/site.ts";

const identity = z.object({
  _id: z.string().regex(/^[0-9a-f]{24}$/),
  owner: z.string().regex(/^fixture-[0-9a-f]{32}$/),
});
export const saved = bookmarkSchema.extend({
  ...identity.shape,
  created_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/).refine(value => {
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString() === value;
  }),
}).strict();
const change = z.discriminatedUnion("op", [
  z.object({ at: z.number().int(), op: z.literal("put"), row: saved }).strict(),
  z.object({ at: z.number().int(), op: z.literal("delete"), row: identity.strict() }).strict(),
]);
export type Change = z.infer<typeof change>;

// A reversible namespace for the 12-byte ObjectId in the staging UUID column.
export function mappedId(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) throw new Error("Invalid bookmark identifier");
  return `00000000-${id.slice(0, 4)}-${id.slice(4, 8)}-${id.slice(8, 12)}-${id.slice(12)}`;
}

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function valid(ok: boolean): asserts ok {
  if (!ok) throw new Error("Invalid bookmark trial");
}

// The source contract is an immutable, complete snapshot in ascending ObjectId
// order plus contiguous changes from its cutoff. Never use listBookmarks as input.
export function prepareCopy(snapshot: BookmarkDoc[], journal: Change[], expectedCount: number) {
  const initial = z.array(saved).safeParse(snapshot);
  const delta = z.array(change).safeParse(journal);
  valid(initial.success && delta.success && expectedCount === initial.data.length);
  const current = new Map<string, BookmarkDoc>();
  const deleted = new Set<string>();
  const actions: Change[] = [];
  let previous = "";
  for (const row of initial.data) {
    valid(row._id > previous);
    previous = row._id;
    current.set(row._id, row);
    actions.push({ op: "put", row, at: 0 });
  }
  for (const [index, event] of delta.data.entries()) {
    const { _id, owner } = event.row;
    const prior = current.get(_id);
    valid(event.at === index + 1 && !deleted.has(_id) && (!prior || prior.owner === owner));
    if (event.op === "delete") {
      valid(!!prior);
      current.delete(_id);
      deleted.add(_id);
    } else {
      current.set(_id, event.row);
    }
    actions.push(event);
  }
  return { actions, expected: Array.from(current.values()), manifest: digest(initial.data), journal: delta.data };
}

type Progress = { cursor_count: number; manifest: string; journal_prefix: string };
function prefix(plan: ReturnType<typeof prepareCopy>, cursor: number) {
  return digest(plan.journal.slice(0, Math.max(0, cursor - (plan.actions.length - plan.journal.length))));
}

export function localPool(role: "bookmark_trial" | "sdv_site_client", peer = false) {
  const prefix = peer ? "BOOKMARK_TRIAL_PEER_" : "BOOKMARK_TRIAL_";
  const port = Number(process.env[prefix + "PORT"]);
  const password = process.env[prefix + (role === "bookmark_trial" ? "OWNER" : "SITE")];
  if (peer) valid(port !== Number(process.env.BOOKMARK_TRIAL_PORT));
  if (process.env.NODE_ENV !== "test" || process.env.BOOKMARK_TRIAL_RUN !== "local" || process.env.VERCEL || !password ||
      !Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("Isolated bookmark trial required");
  }
  return new Pool({
    user: role, password, port, host: "127.0.0.1", database: "sdv_bookmark_trial", max: 1,
    connectionTimeoutMillis: 3000, statement_timeout: 5000, ssl: false,
  });
}

// One batch per invocation. After an uncertain commit, call again using the
// identical snapshot and a journal with the same or a longer verified prefix.
export async function copyBatch(snapshot: BookmarkDoc[], journal: Change[], expectedCount: number, limit = 100) {
  valid(Number.isSafeInteger(limit) && limit > 0 && limit <= 500);
  const plan = prepareCopy(snapshot, journal, expectedCount);
  const pool = localPool("bookmark_trial");
  try {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("INSERT INTO sdv_site.bookmark_copy_progress VALUES (true,0,$1,$2) ON CONFLICT DO NOTHING",
        [plan.manifest, digest([])]);
      const { rows: [state] } = await c.query<Progress>(
        "SELECT * FROM sdv_site.bookmark_copy_progress WHERE singleton FOR UPDATE");
      const start = state.cursor_count;
      valid(state.manifest === plan.manifest && start <= plan.actions.length &&
        state.journal_prefix === prefix(plan, start));
      const batch = plan.actions.slice(start, start + limit);
      for (const event of batch) {
        const id = mappedId(event.row._id);
        const actor = event.row.owner;
        await c.query("SELECT set_config('sdv.actor',$1,true)", [actor]);
        if (event.op === "delete") {
          const removed = await c.query("DELETE FROM sdv_site.bookmarks WHERE id=$1 AND actor=$2", [id, actor]);
          valid(removed.rowCount === 1);
        } else {
          const { name, tag, assets, sql, created_at } = event.row;
          const inserted = await c.query(
            `INSERT INTO sdv_site.bookmarks(id,actor,name,tag,assets,query_text,created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name,tag=excluded.tag,assets=excluded.assets,
               query_text=excluded.query_text,created_at=excluded.created_at
             WHERE sdv_site.bookmarks.actor=excluded.actor AND $8`,
            [id, actor, name, tag, assets, sql, created_at, event.at > 0]);
          valid(inserted.rowCount === 1);
        }
      }
      const end = start + batch.length;
      await c.query("UPDATE sdv_site.bookmark_copy_progress SET cursor_count=$1,journal_prefix=$2 WHERE singleton",
        [end, prefix(plan, end)]);
      await c.query("COMMIT");
      return { applied: batch.length, cursor: end, complete: end === plan.actions.length };
    } finally {
      // Destroy on both paths. A failed transaction rolls back on disconnect.
      c.release(true);
    }
  } catch {
    throw new Error("Bookmark copy failed");
  } finally {
    await pool.end();
  }
}

function compareRows(expected: BookmarkDoc[], actual: BookmarkDoc[]) {
  const remaining = new Map(expected.map(row => [row._id, row]));
  let extra = 0, wrongOwner = 0, changed = 0;
  for (const row of actual) {
    const source = remaining.get(row._id);
    if (!source) extra++;
    else if (source.owner !== row.owner) wrongOwner++;
    else if (!isDeepStrictEqual(source, row)) changed++;
    remaining.delete(row._id);
  }
  return { missing: remaining.size, extra, wrongOwner, changed };
}

// Supply an independent full source read at the same cutoff, including the
// identities whose final bookmark was removed. Emit counts only, even on failure.
export async function shadowRead(
  source: BookmarkDoc[],
  views: ReadonlyMap<string, BookmarkDoc[]>,
  expectedCount: number,
) {
  const { expected } = prepareCopy(source, [], expectedCount);
  const owners = Array.from(views.keys());
  valid(owners.length > 0 && owners.every(a => /^fixture-[0-9a-f]{32}$/.test(a)) &&
    expected.every(row => views.has(row.owner)));
  const mapId = (row: BookmarkDoc) => ({ ...row, _id: mappedId(row._id) });
  const mapped = expected.map(mapId);
  // Mongo orders by time alone. Preserve the source's observed tie order,
  // including which tied row actually appeared at the 200-row boundary.
  const observed = new Map<string, BookmarkDoc[]>();
  for (const actor of owners) {
    const result = z.array(saved).max(200).safeParse(views.get(actor));
    valid(result.success && result.data.every(row => row.owner === actor));
    observed.set(actor, result.data.map(mapId));
  }
  const pool = localPool("bookmark_trial");
  const viewer = localPool("sdv_site_client");
  try {
    const store = siteStore(viewer);
    const { rows } = await pool.query<Omit<BookmarkDoc, "created_at"> & { created_at: Date; precise: boolean }>(
      "SELECT id AS _id,actor AS owner,name,tag,assets,query_text AS sql,created_at, " +
      "created_at = date_trunc('milliseconds', created_at) AS precise FROM sdv_site.bookmarks");
    const full = compareRows(mapped, rows.map(({ precise, ...row }) => ({
      ...row, created_at: precise ? row.created_at.toISOString() : "precision mismatch",
    })));
    let viewDifferences = 0;
    for (const [actor, list] of observed) {
      if (!isDeepStrictEqual(list, await store.listBookmarks(actor))) viewDifferences++;
    }
    return {
      sourceRows: source.length, targetRows: rows.length, ...full, viewDifferences,
      parity: viewDifferences === 0 && Object.values(full).every(n => n === 0),
      cohortAuthorized: false as const,
    };
  } catch {
    throw new Error("Bookmark comparison failed");
  } finally {
    await Promise.all([pool.end(), viewer.end()]);
  }
}
