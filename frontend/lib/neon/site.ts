import { randomUUID } from "node:crypto";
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
  async function run<T>(actor: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    if (!/^fixture-[a-f0-9]{32}$/.test(actor)) throw new Error("Synthetic member required");
    const c = await pool.connect().catch(() => {
      throw new Error("Site database unavailable");
    });
    let discard = false;
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL statement_timeout = '3s'");
      await c.query("SELECT set_config('sdv.actor', $1, true)", [actor]);
      const result = await fn(c);
      await c.query("COMMIT");
      return result;
    } catch {
      try {
        await c.query("ROLLBACK");
      } catch {
        discard = true;
      }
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
    listBookmarks(actor: string): Promise<BookmarkDoc[]> {
      return run(actor, async (c) => {
        const { rows } = await c.query<Omit<BookmarkDoc, "created_at"> & { timestamp: Date }>(
          "SELECT id AS _id,name,tag,assets,query_text AS sql,actor AS owner,created_at AS timestamp " +
            "FROM sdv_site.bookmarks WHERE actor=$1 ORDER BY created_at DESC,id LIMIT 200",
          [actor],
        );
        return rows.map(({ timestamp, ...fields }) => ({ ...fields, created_at: timestamp.toISOString() }));
      });
    },
    insertBookmark(input: BookmarkInput, actor: string) {
      const b = bookmarkSchema.parse(input);
      return run(actor, async (c) => {
        await active(c);
        const id = randomUUID();
        await c.query(
          "INSERT INTO sdv_site.bookmarks(id,actor,name,tag,assets,query_text) VALUES ($1,$2,$3,$4,$5,$6)",
          [id, actor, b.name, b.tag, b.assets, b.sql],
        );
        return id;
      });
    },
    deleteBookmark(id: string, actor: string) {
      return run(
        actor,
        async (c) =>
          (await c.query("DELETE FROM sdv_site.bookmarks WHERE actor=$1 AND id::text=$2", [actor, id]))
            .rowCount === 1,
      );
    },
  };
}
