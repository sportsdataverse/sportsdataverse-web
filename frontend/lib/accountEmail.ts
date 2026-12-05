/**
 * The site's check of a typed address, ported from sdv-db `sdv_db.api.tiers`
 * `normalize_email` so a form refuses what sdv-db would. sdv-db names every
 * `email:` owner itself (sdv-db#330); keep this in step with its rule;
 * test/accountEmail.test.ts pins the cases.
 */

const EMAIL_RE =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** Lowercased, trimmed address, or null when it is not a plain address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}
