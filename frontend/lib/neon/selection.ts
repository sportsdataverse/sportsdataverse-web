import type { Pool } from "pg";
import type { siteStore } from "./site.ts";

let staged: { pool: Pool; store: ReturnType<typeof siteStore> } | undefined;

export async function selectedStore() {
  const mode = process.env.SDV_SITE_STORE;
  if (mode === undefined && !staged) return null;
  if (mode !== "neon-synthetic") throw new Error("Invalid site store");
  const { sitePool, siteStore } = await import("./site.ts");
  if (!staged) {
    const pool = sitePool();
    staged = { pool, store: siteStore(pool) };
  }
  return staged.store;
}

export async function closeStagingStore() {
  const current = staged;
  staged = undefined;
  await current?.pool.end();
}
