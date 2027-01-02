/** Synthetic journal only. Each side uses a different disposable loopback cluster. */
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import { locked, recordMutation } from "./bookmark-stream.ts";

function requireMatch(ok: boolean) {
  if (!ok) throw new Error("Relay held");
}

export function initializeRelay(peer: boolean, run: string) {
  return locked(async (c, state) => {
    requireMatch(state.phase === "seed" && /^[0-9a-f]{32}$/.test(run));
    const existing = await c.query(
      "SELECT FROM trial.legacy UNION ALL SELECT FROM trial.events UNION ALL SELECT FROM trial.snapshot " +
      "UNION ALL SELECT FROM sdv_site.members UNION ALL SELECT FROM trial.removed LIMIT 1"
    );
    requireMatch(!existing.rowCount);
    await c.query("CREATE TABLE trial.relay (singleton boolean PRIMARY KEY CHECK(singleton), " +
      "run text NOT NULL, peer boolean NOT NULL, sealed boolean NOT NULL DEFAULT false)");
    await c.query("INSERT INTO trial.relay VALUES (true,$1,$2,false)", [run, peer]);
    await c.query("UPDATE trial.control SET phase=$1", [peer ? "frozen" : "copy"]);
  }, peer);
}

// The same local control row serializes admission and sealing. Commit the
// writer stop BEFORE attempting a connection to the other database.
export function sealRelay(peer: boolean) {
  return locked(async (c, state) => {
    requireMatch(state.phase === (peer ? "target" : "copy"));
    const update = await c.query("UPDATE trial.relay SET sealed=true WHERE NOT sealed AND peer=$1", [peer]);
    requireMatch(update.rowCount === 1);
    await c.query("UPDATE trial.control SET phase='frozen',applied=newest");
    return state.newest;
  }, peer);
}

// Full comparison for small fixtures. Never emit either data set. Keep timestamps
// in microseconds so the JavaScript Date conversion cannot conceal a mismatch.
async function evidence(c: PoolClient, peer: boolean) {
  const roster = await c.query("SELECT legacy,actor,verified FROM trial.owners ORDER BY legacy");
  // A healthy data copy with a stale or unverified subject would restore access incorrectly.
  const subjects = await c.query(
    "SELECT o.subject,o.login,o.actor,o.verified,t.legacy FROM sdv_site.bookmark_owners o " +
    "FULL JOIN trial.owners t ON t.actor=o.actor ORDER BY o.subject"
  );
  requireMatch(subjects.rowCount === roster.rowCount &&
    subjects.rows.every(r => r.subject && r.verified && r.login === r.legacy) &&
    roster.rows.every(r => r.verified));
  const rows = await c.query("SELECT id,actor,name,tag,assets,query_text, " +
    "(extract(epoch FROM created_at)*1000000)::bigint AS us FROM " +
    (peer ? "sdv_site.bookmarks" : "trial.mapped") + " ORDER BY id");
  const erased = await c.query("SELECT actor FROM " +
    (peer ? "sdv_site.members" : "trial.owners") + " WHERE erased ORDER BY actor");
  const removed = await c.query("SELECT id FROM trial.removed ORDER BY id");
  return [roster.rows, subjects.rows, rows.rows, erased.rows, removed.rows];
}

async function runId(c: PoolClient, peer: boolean, sealed: boolean) {
  const result = await c.query("SELECT run FROM trial.relay WHERE peer=$1 AND sealed=$2", [peer, sealed]);
  requireMatch(result.rowCount === 1 && /^[0-9a-f]{32}$/.test(result.rows[0].run));
  return result.rows[0].run as string;
}

// The sender is read-only here. A lost reply after a receive commit can be
// retried from the receiver's checkpoint. Only an explicit finish may open it.
export function relayPage(reverse: boolean, finish = false) {
  return locked(async (sender, sent) => {
    requireMatch(sent.phase === "frozen");
    const run = await runId(sender, reverse, true);
    return locked(async (receiver, cursor) => {
      requireMatch(cursor.phase === "frozen");
      requireMatch(await runId(receiver, !reverse, reverse) === run);
      requireMatch(cursor.applied === cursor.newest && cursor.applied <= sent.newest);
      if (finish) {
        requireMatch(cursor.applied === sent.newest);
        requireMatch(isDeepStrictEqual(await evidence(sender, reverse), await evidence(receiver, !reverse)));
        await receiver.query("UPDATE trial.control SET phase=$1", [reverse ? "returned" : "target"]);
      } else {
        const page = await sender.query(
          "SELECT seq,side,event FROM trial.events WHERE seq>$1 ORDER BY seq LIMIT 50", [cursor.applied]);
        requireMatch(page.rowCount === Math.min(50, sent.newest - cursor.applied));
        for (const row of page.rows) {
          requireMatch(row.seq === ++cursor.applied && row.side === (reverse ? "target" : "copy"));
          await recordMutation(receiver, row.event, !reverse);
        }
        await receiver.query("UPDATE trial.control SET applied=$1,newest=$1", [cursor.applied]);
      }
      return { pending: sent.newest - cursor.applied, trafficAuthorized: false };
    }, !reverse);
  }, reverse);
}
