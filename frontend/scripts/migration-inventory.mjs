// Offline by default. An approved operator supplies a read-only Db explicitly.
// Never return arbitrary collection names, field values, driver errors or documents.
export const sources = Object.freeze([
  "explore_bookmarks", "people", "responses", "sticker_requests", "packages",
  "projects", "workspace_activation", "workspace_daily_updates", "workspace_live_slots",
  "workspace_managed_embeds", "workspace_scouting_reports", "admin_audit",
  "model_runs", "db_status", "rate_limits",
]);

const count = n => Number.isSafeInteger(n) && n >= 0;

export function bookmarkSummary() {
  // Only the final totals may leave the source. Keep the owner grouping in Mongo.
  const owner = { $cond: [
    { $eq: [{ $type: "$owner" }, "string"] },
    { $trim: { input: "$owner" } }, "",
  ] };
  return [
    { $project: { _id: 0, owner, original: "$owner" } },
    { $group: {
      _id: "$owner", records: { $sum: 1 },
      invalid: { $sum: { $cond: [
        { $or: [{ $eq: ["$owner", ""] }, { $ne: ["$owner", "$original"] }] }, 1, 0,
      ] } },
    } },
    { $group: {
      _id: null, records: { $sum: "$records" }, invalid: { $sum: "$invalid" },
      owners: { $sum: { $cond: [{ $ne: ["$_id", ""] }, 1, 0] } },
      beyondPage: { $sum: { $max: [{ $subtract: ["$records", 200] }, 0] } },
    } },
    { $project: { _id: 0, records: 1, invalid: 1, owners: 1, beyondPage: 1 } },
  ];
}

export async function inventory(db) {
  const snapshot = { counts: {}, unclassified: null, bookmarks: null, holds: [] };
  const { counts, holds } = snapshot;
  const options = { maxTimeMS: 5000 };
  let names;
  try {
    const all = await db.listCollections({}, { ...options, nameOnly: true }).toArray();
    if (!all.every(x => typeof x.name === "string" && x.name)) throw new Error();
    names = new Set(all.map(x => x.name));
  } catch {
    holds.push("catalog unavailable");
    return snapshot;
  }
  snapshot.unclassified = [...names].filter(name => !sources.includes(name)).length;
  if (snapshot.unclassified) holds.push("classify unknown collections");
  for (const name of sources) {
    counts[name] = null;
    if (!names.has(name)) {
      holds.push(name + " absent or hidden");
      continue;
    }
    try {
      const total = await db.collection(name).countDocuments({}, options);
      if (!count(total)) throw new Error();
      counts[name] = total;
    } catch {
      holds.push(name + " count unavailable");
    }
  }
  const total = counts.explore_bookmarks;
  if (total === null) return snapshot;
  try {
    const rows = await db.collection("explore_bookmarks").aggregate(
      bookmarkSummary(), { ...options, allowDiskUse: false, collation: { locale: "simple" } },
    ).toArray();
    if (rows.length > 1 || (!rows.length && total)) throw new Error();
    const { records, owners, invalid, beyondPage } = rows.length
      ? rows[0] : { records: 0, owners: 0, invalid: 0, beyondPage: 0 };
    if (![records, owners, invalid, beyondPage].every(count) || records !== total ||
        owners > total || invalid > total || beyondPage > total ||
        (!invalid && total && !owners)) throw new Error();
    snapshot.bookmarks = { records, owners, invalid, beyondPage };
    if (invalid) holds.push("resolve malformed bookmark owners");
    if (!records) holds.push("no bookmark sample");
  } catch {
    holds.push("bookmark summary unavailable or changed");
  }
  return snapshot;
}
