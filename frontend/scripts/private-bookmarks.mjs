// Synthetic, server-side, one subject per short-lived private binding.
// The caller supplies a dedicated pool. No host or identity comes from HTTP.
import { timingSafeEqual } from "node:crypto";

const path = "/v1/sdv/bookmarks";
const secret = /^[a-f0-9]{64}$/;
const reply = (status, data = {}) => Response.json(data, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export function bookmarkRoute(pool, { key, expires, subject, login, generation }) {
  const remaining = expires - Date.now();
  if (!Number.isSafeInteger(expires) || remaining <= 0 || remaining > 900000 ||
      typeof key !== "string" || !secret.test(key) ||
      typeof subject !== "string" || !/^subject-[0-9a-f]{32}$/.test(subject) ||
      typeof login !== "string" || !/^source-[0-9a-f]{24}$/.test(login) ||
      typeof generation !== "string" || !/^[0-9a-f]{32}$/.test(generation)) {
    throw new Error("Invalid synthetic binding");
  }
  const credential = Buffer.from(key, "hex");
  return async request => {
    const url = new URL(request.url);
    if (request.method !== "GET" || url.pathname !== path || url.search || request.body) return reply(404);
    const auth = request.headers.get("authorization") ?? "";
    if (!auth.startsWith("Bearer ") || !secret.test(auth.slice(7)) ||
        !timingSafeEqual(Buffer.from(auth.slice(7), "hex"), credential) || Date.now() >= expires) {
      return reply(401);
    }
    // Reject a credential paired with the wrong client configuration.
    if (request.headers.get("x-trial-subject") !== subject ||
        request.headers.get("x-trial-login") !== login ||
        request.headers.get("x-trial-generation") !== generation) return reply(403);
    if (request.signal.aborted) return reply(503);
    try {
      const { rows } = await pool.query(
        "select sdv_site.private_bookmarks($1,$2,$3) as result " +
        "where current_user = 'sdv_route_reader' and current_user = session_user " +
        "and current_database() in ('sdv_bookmark_trial','sdv_synthetic_ha') and not pg_is_in_recovery()",
        [subject, login, generation],
      );
      if (rows.length !== 1 || Date.now() >= expires || request.signal.aborted) return reply(503);
      const result = rows[0].result;
      if (result === null) return reply(403);
      if (!Array.isArray(result) || result.length > 200 ||
          result.some(id => typeof id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))) {
        return reply(503);
      }
      return reply(200, { ids: result });
    } catch {
      return reply(503);
    }
  };
}
