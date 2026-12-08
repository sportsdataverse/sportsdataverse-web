import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";

/**
 * Staff: Data API accounts with this month's usage (sdv-db `GET /v1/admin/accounts`).
 * The admin key stays server-side; only the filters below pass through.
 */
const PARAMS = ["q", "tier", "limit", "offset"];

export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const src = new URL(req.url).searchParams;
  const qs = new URLSearchParams();
  for (const p of PARAMS) {
    const v = src.get(p);
    if (v) qs.set(p, v);
  }
  return forward(await keysApi(`/v1/admin/accounts?${qs}`));
}
