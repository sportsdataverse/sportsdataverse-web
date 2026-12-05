/**
 * sdv-db#330: act-as (`X-SDV-Owner`) refuses an `email:` owner whose address
 * sdv-db never saw proved (a Google sign-in, an email link, or verify-email):
 * 403 `{"detail": {"error": "address_not_proved"}}`. Retrying cannot help; a
 * fresh sign-in proves it. Its own module, free of server code, because
 * lib/billing.ts (and so the browser's BillingButton) uses it too.
 */

export const NOT_PROVED = "address_not_proved";

/** What a visitor refused that way is told (the routes answer 401: sign in, then try again). */
export const SIGN_IN_AGAIN = "Sign in again (with an email link or Google) to confirm your address.";

/** `error` is sdv-db's `detail.error`. */
export function notProved(status: number, error: unknown): boolean {
  return status === 403 && error === NOT_PROVED;
}
