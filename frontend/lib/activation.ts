import { ensureWebIndex } from "./webIndexes.ts";
import { createHmac } from "node:crypto";
import type { Db } from "mongodb";
import { TIERS, type TierName } from "./tiers.ts";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const collection = (db: Db) => db.collection<Milestones>("workspace_activation");

export type Action = "query" | "save" | "export";
export type Activity = Action | "visit" | "delete";
type Milestone = Action | "returned";
type Plan = TierName | "scale";
type Milestones = {
  _id: string;
  plan?: Plan;
  expiresAt: Date;
} & Partial<Record<Milestone, Date>>;

const validPlan = (tier: unknown): tier is Plan =>
  typeof tier === "string" && (tier === "scale" || Object.hasOwn(TIERS, tier));

export function subject(owner: string, secret: string) {
  if (!secret) throw new Error("Missing workspace analytics secret");
  return createHmac("sha256", secret).update("workspace-activation:v1\0").update(owner).digest("hex");
}

export const ensureExpiry = (db: Db) =>
  ensureWebIndex(db, "activity");

// One short-lived record per pseudonymous account. A server-rendered page visit
// supplies the verified plan but cannot count as a query or a return.
export async function record(db: Db, id: string, action: Activity, at: Date, tier?: unknown) {
  const accounts = collection(db);
  const key = { _id: id };
  if (action === "delete") {
    await accounts.deleteOne(key);
    return [];
  }
  const row = await accounts.findOneAndUpdate(key, {
    $set: { expiresAt: new Date(at.getTime() + 90 * DAY) },
  }, { upsert: true, returnDocument: "after" });
  if (!row) return [];
  if (!row.plan && validPlan(tier)) {
    await accounts.updateOne({ ...key, plan: { $exists: false } }, { $set: { plan: tier } });
  }
  if (action === "visit") return [];
  const firsts: Milestone[] = [];
  if (!row[action]) firsts.push(action);
  const elapsed = row.query ? at.getTime() - row.query.getTime() : -1;
  if (!row.returned && elapsed >= DAY && elapsed <= WEEK) firsts.push("returned");
  const recorded: Milestone[] = [];
  for (const name of firsts) {
    // Conditional writes deduplicate simultaneous submissions across workers.
    const result = await accounts.updateOne({ ...key, [name]: { $exists: false } }, { $set: { [name]: at } });
    if (result.modifiedCount) recorded.push(name);
  }
  return recorded;
}

// Only fixed action names go through the shared platform ingestion path.
// The pseudonym, plan, and time of each action stay in the web database.
export function beaconBatch(firsts: readonly Milestone[]) {
  return { events: firsts.map(name => ({
    table: "client_event",
    row: { type: "platform_action", name: "workspace_first_" + name, path: "/workspace", value: null, login: null },
  })) };
}

function cohort(plan: string) {
  return { plan, accounts: 0, queries: 0, saves: 0, exports: 0, eligible: 0, returned: 0 };
}
export type Cohort = ReturnType<typeof cohort>;

type SummaryInput = Omit<Milestones, "_id">;
export async function summarize(records: AsyncIterable<SummaryInput> | Iterable<SummaryInput>, asOf: Date) {
  const groups = new Map<string, Cohort>();
  for await (const record of records) {
    if (record.expiresAt <= asOf) continue;
    const plan = validPlan(record.plan) ? record.plan === "scale" ? "Scale" : TIERS[record.plan].label : "Unknown";
    const group = groups.get(plan) ?? cohort(plan);
    group.accounts++;
    if (record.query) group.queries++;
    if (record.save) group.saves++;
    if (record.export) group.exports++;
    // Give each account the entire seven days before including it in the rate.
    if (record.query && asOf.getTime() - record.query.getTime() >= WEEK) {
      group.eligible++;
      if (record.returned) group.returned++;
    }
    groups.set(plan, group);
  }
  return [...groups.values()].sort((a, b) => a.plan.localeCompare(b.plan));
}

export function activationReport(db: Db, asOf = new Date()) {
  const records = collection(db).find({ expiresAt: { $gt: asOf } }, { projection: { _id: 0 }, maxTimeMS: 5000 });
  return summarize(records, asOf);
}
