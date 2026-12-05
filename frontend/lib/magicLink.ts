import { createHash, randomBytes } from "node:crypto";
import type { Db } from "mongodb";

/**
 * Email magic links. sdv-db has no magic-link route, so the web app owns this
 * one: a 256-bit token, stored only as its SHA-256 in Mongo `magic_links`,
 * single use, 15 minutes. The link opens a page with a button, and only that
 * button's POST (next-auth's own CSRF-checked sign-in) spends the token, so a
 * mail scanner that fetches the link does not log the visitor in or burn it.
 *
 * The session it makes is the same `email:` owner a password account has
 * (lib/accountEmail.ts), and mail goes to the canonical address only.
 */
export const MAGIC_TTL_MS = 15 * 60 * 1000;

type MagicDoc = { _id: string; owner: string; email: string; expiresAt: Date };

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function ensureMagicIndex(db: Db): Promise<void> {
  // Mongo's TTL sweep is lazy (about a minute); consume checks expiry itself
  await db.collection<MagicDoc>("magic_links").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection<MagicDoc>("magic_links").createIndex({ owner: 1 }); // a sign-in spends the owner's others
}

/** A fresh token for `owner`; the caller mails it to `email`. */
export async function createMagicToken(db: Db, owner: string, email: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.collection<MagicDoc>("magic_links").insertOne({
    _id: hash(token),
    owner,
    email,
    expiresAt: new Date(now.getTime() + MAGIC_TTL_MS),
  });
  return token;
}

/**
 * Spend a token: the `{ owner, email }` it was made for, or null when it is
 * unknown, used or expired. The delete is the claim, so two parallel uses of
 * one link cannot both win.
 */
export async function consumeMagicToken(
  db: Db,
  token: unknown,
  now = new Date()
): Promise<{ owner: string; email: string } | null> {
  if (!isToken(token)) return null;
  const links = db.collection<MagicDoc>("magic_links");
  const doc = await links.findOne({ _id: hash(token) });
  if (!doc) return null;
  const { deletedCount } = await links.deleteOne({ _id: doc._id });
  if (deletedCount !== 1 || doc.expiresAt.getTime() <= now.getTime()) return null;
  // one sign-in spends every link that address was sent
  await links.deleteMany({ owner: doc.owner });
  return { owner: doc.owner, email: doc.email };
}

/**
 * The address a live token signs in as, without spending it. The link page
 * shows it, so a visitor sent someone else's link sees whose account it is
 * before pressing the button.
 */
export async function peekMagicToken(db: Db, token: unknown, now = new Date()): Promise<string | null> {
  if (!isToken(token)) return null;
  const doc = await db.collection<MagicDoc>("magic_links").findOne({ _id: hash(token) });
  return doc && doc.expiresAt.getTime() > now.getTime() ? doc.email : null;
}

const isToken = (token: unknown): token is string => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);

export function magicLinkEmail(url: string): { subject: string; html: string; text: string } {
  const safe = url.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
  return {
    subject: "Your SportsDataverse sign-in link",
    html: `<p>Open this link to sign in to SportsDataverse:</p>
<p><a href="${safe}">Sign in</a></p>
<p>It works once and expires in 15 minutes. If you didn't ask for it, ignore this email.</p>
<p>— SportsDataverse</p>`,
    text: `Open this link to sign in to SportsDataverse:\n\n${url}\n\nIt works once and expires in 15 minutes. If you didn't ask for it, ignore this email.\n\n— SportsDataverse`,
  };
}
