import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import {
  mappedId, publicId, requireSyntheticOwner, storageId, UnverifiedBookmarkOwner, type BookmarkOwner,
} from "./bookmarkLinks.ts";
import { Pool, type PoolClient } from "pg";
import { QUESTIONS, JOIN_SECTIONS, SURVEY_SECTIONS } from "../../content/survey.ts";
import { validateAnswers } from "../survey.ts";
import { bookmarkSchema, type BookmarkInput, type BookmarkDoc } from "../platform/schemas.ts";

export function sitePool(env: NodeJS.ProcessEnv = process.env): Pool {
  const host = env.SDV_NEON_STAGE_HOST ?? "";
  const password = env.SDV_NEON_SITE_PASSWORD;
  if (
    env.SDV_SITE_STORE !== "neon-synthetic" ||
    env.NODE_ENV === "production" ||
    env.VERCEL ||
    !/^ep-[a-z0-9-]+-pooler(?:\.c-\d+)?\.us-east-1\.aws\.neon\.tech$/.test(host) ||
    !password
  ) {
    throw new Error("Isolated site staging configuration required");
  }
  const pool = new Pool({
    host,
    port: 5432,
    user: "sdv_site_client",
    database: "neondb",
    password,
    ssl: { rejectUnauthorized: true },
    max: 5,
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 10000,
  });
  pool.on("error", () => console.error("Site database connection lost"));
  return pool;
}

export function siteStore(pool: Pool) {
  // Only trusted server code supplies the authenticated actor. Never take
  // this value from a submitted body. SET LOCAL expires with the transaction.
  async function run<T>(member: BookmarkOwner, fn: (c: PoolClient, actor: string) => Promise<T>): Promise<T> {
    requireSyntheticOwner(member);
    const c = await pool.connect().catch(() => {
      throw new Error("Site database unavailable");
    });
    let discard = false;
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL statement_timeout = '3s'");
      const actor = typeof member === "string" ? member : (
        await c.query<{ actor: string | null }>("SELECT sdv_site.bookmark_actor($1,$2,$3) AS actor", [
          member.subject, member.login, member.generation,
        ])
      ).rows[0]?.actor;
      if (!actor) throw new UnverifiedBookmarkOwner();
      await c.query("SELECT set_config('sdv.actor', $1, true)", [actor]);
      const result = await fn(c, actor);
      await c.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await c.query("ROLLBACK");
      } catch {
        discard = true;
      }
      if (error instanceof UnverifiedBookmarkOwner) throw error;
      throw new Error("Site database request failed");
    } finally {
      c.release(discard);
    }
  }

  async function active(c: PoolClient) {
    const { rows } = await c.query("SELECT sdv_site.open_member() AS active");
    if (!rows[0]?.active) throw new Error("Erased member");
  }

  return {
    submit(actor: string, source: "join" | "survey", raw: unknown) {
      const parsed = validateAnswers(QUESTIONS, source === "join" ? JOIN_SECTIONS : SURVEY_SECTIONS, raw);
      if (!parsed.ok) throw new Error("Invalid submission");
      return run(actor, async (c) => {
        await active(c);
        await c.query("INSERT INTO sdv_site.submissions(id,actor,source,answers) VALUES ($1,$2,$3,$4)", [
          randomUUID(),
          actor,
          source,
          JSON.stringify(parsed.answers),
        ]);
        if (source === "join") {
          await c.query("UPDATE sdv_site.members SET newsletter_requested=$2 WHERE actor=$1 AND NOT erased", [
            actor,
            parsed.answers.wants_newsletter === "yes",
          ]);
        }
      });
    },
    erase(actor: string) {
      return run(actor, async (c) => {
        await c.query("SELECT sdv_site.erase_member()");
      });
    },
    listBookmarks(member: BookmarkOwner): Promise<BookmarkDoc[]> {
      return run(member, async (c, actor) => {
        const { rows } = await c.query<Omit<BookmarkDoc, "created_at"> & { timestamp: Date }>(
          "SELECT id AS _id,name,tag,assets,query_text AS sql,actor AS owner,created_at AS timestamp " +
            "FROM sdv_site.bookmarks WHERE actor=$1 ORDER BY created_at DESC,id LIMIT 200",
          [actor],
        );
        return rows.map(({ timestamp, ...fields }) => ({
          ...fields,
          ...(typeof member === "string" ? {} : { _id: publicId(fields._id), owner: member.login }),
          created_at: timestamp.toISOString(),
        }));
      });
    },
    insertBookmark(input: BookmarkInput, member: BookmarkOwner) {
      const b = bookmarkSchema.parse(input);
      return run(member, async (c, actor) => {
        if (typeof member === "string") await active(c);
        const id = mappedId(new ObjectId().toHexString());
        await c.query(
          "INSERT INTO sdv_site.bookmarks(id,actor,name,tag,assets,query_text,created_at) " +
            "VALUES ($1,$2,$3,$4,$5,$6,date_trunc('milliseconds',clock_timestamp()))",
          [id, actor, b.name, b.tag, b.assets, b.sql],
        );
        return typeof member === "string" ? id : publicId(id);
      });
    },
    deleteBookmark(id: string, member: BookmarkOwner) {
      return run(member, async (c, actor) => {
        const key = storageId(id);
        if (!key) return false;
        return (await c.query("DELETE FROM sdv_site.bookmarks WHERE actor=$1 AND id=$2", [actor, key]))
          .rowCount === 1;
      });
    },
  };
}
