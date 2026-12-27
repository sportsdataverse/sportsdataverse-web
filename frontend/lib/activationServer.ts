import { after } from "next/server";
import { beaconBatch, ensureExpiry, record, subject, type Activity } from "./activation";
import { sendBatch } from "./platform/ingest";

let ready: Promise<string> | undefined;

export function analyticsEnabled() {
  return process.env.SDV_WORKSPACE_ANALYTICS === "1" && Boolean(process.env.NEXTAUTH_SECRET);
}

// Only the account's HMAC leaves the request. Capture the action time now,
// before Next schedules the background work. Cleanup works after opt-out.
export function trackActivity(owner: string, action: Activity, tier?: unknown) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || (!analyticsEnabled() && action !== "delete")) return;
  const id = subject(owner, secret);
  const at = new Date();
  after(async () => {
    try {
      const { connectToDatabase } = await import("./mongodb");
      const { db } = await connectToDatabase();
      if (action !== "delete") {
        ready ??= ensureExpiry(db).catch(error => { ready = undefined; throw error; });
        await ready;
      }
      const firsts = await record(db, id, action, at, tier);
      if (firsts.length) await sendBatch(JSON.stringify(beaconBatch(firsts)));
    } catch {
      console.warn("Workspace analytics unavailable");
    }
  });
}
