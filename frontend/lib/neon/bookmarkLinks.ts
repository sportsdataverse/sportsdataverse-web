// Only internal fixture callers may supply a raw actor. HTTP routes pass
// the server session, even when a subject is missing, so staging fails closed.
export type BookmarkOwner = string | { login: string; subject?: string; generation?: unknown };
export class UnverifiedBookmarkOwner extends Error {}

export function requireSyntheticOwner(owner: BookmarkOwner) {
  if (typeof owner === "string") {
    if (!/^fixture-[a-f0-9]{32}$/.test(owner)) throw new Error("Synthetic member required");
  } else if (
    typeof owner.generation !== "string" || !/^[a-f0-9]{32}$/.test(owner.generation) ||
    typeof owner.subject !== "string" ||
    !/^subject-[a-f0-9]{32}$/.test(owner.subject) ||
    !/^source-[a-f0-9]{24}$/.test(owner.login)
  ) {
    throw new UnverifiedBookmarkOwner();
  }
}

// Reserve the zero prefix for ObjectId-backed rows in this fresh schema.
export function mappedId(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) throw new Error("Invalid bookmark identifier");
  return `00000000-${id.slice(0, 4)}-${id.slice(4, 8)}-${id.slice(8, 12)}-${id.slice(12)}`;
}

const imported = /^00000000-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const native = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function publicId(id: string) {
  return imported.test(id) ? id.slice(9).replaceAll("-", "") : id;
}

export function storageId(id: string) {
  if (/^[0-9a-fA-F]{24}$/.test(id)) return mappedId(id.toLowerCase());
  // Keep links issued by earlier staging builds working, too.
  return native.test(id) ? id : null;
}
