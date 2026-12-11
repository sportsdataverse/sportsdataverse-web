import { NextResponse } from "next/server";
import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";
import { LIMITS, rateLimited } from "@lib/routeLimit";
import { tierChange } from "@lib/staff";

/**
 * Staff: set an account's tier (sdv-db `PUT /v1/admin/accounts/{owner}/tier`).
 *
 * Body: `{ owner, tier, reason, quota_per_month?, rate_per_min? }`. The audit trail's
 * `updated_by` is the signed-in staff login (`gh:<login>`), set here and never read
 * from the request (ACC-2026-0162). Overrides left out are cleared, as sdv-db does.
 */
export async function PUT(req: Request) {
  const { session, deny } = await requireStaffApp();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  const change = tierChange(body, session.login);
  if ("error" in change) {
    return NextResponse.json({ message: change.error, success: false }, { status: change.status });
  }
  const limited = await rateLimited(`staff-tier:${session.login.toLowerCase()}`, LIMITS.staffTier);
  if (limited) return limited;
  const { owner, ...rest } = change;
  return forward(
    await keysApi(`/v1/admin/accounts/${encodeURIComponent(owner)}/tier`, {
      method: "PUT",
      body: JSON.stringify({ ...rest, updated_by: `gh:${session.login.toLowerCase()}` }),
    })
  );
}
