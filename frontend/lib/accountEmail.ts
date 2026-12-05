/**
 * Email account identity, ported from sdv-db `sdv_db.api.tiers`
 * (`normalize_email`, `canonical_email`, `signup_owner`) so a magic-link or
 * Google sign-in lands on the same `email:` owner as an sdv-db password account
 * or signup key. Keep the two in step; test/accountEmail.test.ts pins the cases.
 */

const EMAIL_RE =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** Lowercased, trimmed address, or null when it is not a plain address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

/** The address without its `+tag`: the one mail for its owner goes to. */
export function canonicalEmail(email: string): string {
  const at = email.lastIndexOf("@");
  const local = email.slice(0, at);
  return `${local.split("+", 1)[0] || local}${email.slice(at)}`;
}

/** `email:<canonical address>` for an already-normalized address. */
/**
 * The key a per-address mail limit counts under: the owner with Gmail's ignored
 * dots dropped (googlemail.com is gmail.com), as sdv-db's `_cooldown_key` does,
 * so `j.ohn@` and `john@` share one budget. Owners themselves are not folded.
 */
export function mailKey(owner: string): string {
  const at = owner.lastIndexOf("@");
  const domain = owner.slice(at + 1);
  if (domain !== "gmail.com" && domain !== "googlemail.com") return owner;
  const local = owner.slice(0, at);
  const colon = local.indexOf(":");
  return `${local.slice(0, colon)}:${local.slice(colon + 1).replaceAll(".", "")}@gmail.com`;
}

export function emailOwner(email: string): string {
  return `email:${canonicalEmail(email)}`;
}
