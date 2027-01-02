import { ObjectId, type Document, type WithId } from "mongodb";
import type { BookmarkOwner } from "../neon/bookmarkLinks.ts";
import { selectedStore } from "../neon/selection.ts";
import type { BookmarkDoc, BookmarkInput } from "./schemas";

/** Owner-scoped saved Explore queries (`explore_bookmarks` collection). */

const login = (member: BookmarkOwner) => typeof member === "string" ? member : member.login;
const COLLECTION = "explore_bookmarks";

export async function listBookmarks(member: BookmarkOwner): Promise<BookmarkDoc[]> {
  const store = await selectedStore();
  if (store) return store.listBookmarks(member);
  const owner = login(member);
  const { connectToDatabase } = await import("@lib/mongodb");
  const { db } = await connectToDatabase();
  const docs = await db
    .collection(COLLECTION)
    .find({ owner })
    // The imported UUID preserves ObjectId order for timestamp ties.
    .sort({ created_at: -1, _id: 1 })
    .limit(200)
    .toArray();
  // Whitelist the contract fields — a spread would leak anything else that
  // ever lands on the doc.
  return docs.map((d: WithId<Document>) => ({
    _id: String(d._id),
    name: d.name,
    tag: d.tag,
    assets: d.assets,
    sql: d.sql,
    owner: d.owner,
    created_at: d.created_at,
  }));
}

export async function insertBookmark(bookmark: BookmarkInput, member: BookmarkOwner): Promise<string> {
  const store = await selectedStore();
  if (store) return store.insertBookmark(bookmark, member);
  const owner = login(member);
  const { connectToDatabase } = await import("@lib/mongodb");
  const { db } = await connectToDatabase();
  const result = await db.collection(COLLECTION).insertOne({
    ...bookmark,
    owner,
    created_at: new Date().toISOString(),
  });
  return String(result.insertedId);
}

/** Delete one of the owner's bookmarks; false when not found / not theirs. */
export async function deleteBookmark(id: string, member: BookmarkOwner): Promise<boolean> {
  const store = await selectedStore();
  if (store) return store.deleteBookmark(id, member);
  const owner = login(member);
  const { connectToDatabase } = await import("@lib/mongodb");
  if (!ObjectId.isValid(id)) return false;
  const { db } = await connectToDatabase();
  const result = await db.collection(COLLECTION).deleteOne({ _id: new ObjectId(id), owner });
  return result.deletedCount === 1;
}
