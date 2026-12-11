import { NextResponse } from "next/server";
import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";
import { LIMITS, rateLimited } from "@lib/routeLimit";
import { ownerAction } from "@lib/staff";

/**
 * Staff: suspend or restore an account (sdv-db `POST /v1/admin/accounts/{owner}/suspend`
 * and `/unsuspend`). Body: `{ owner, suspend: boolean, reason }`. A suspended owner is
 * refused on its calls, by key or through the website (the billing portal and the session
 * check stay open; the API's other processes follow within 30 seconds); its keys are not
 * revoked. The
 * audit row's `updated_by` is the signed-in staff login, set here and never read from
 * the request.
 */
export async function POST(req: Request) {
  const { session, deny } = await requireStaffApp();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  const act = ownerAction(body, session.login);
  if ("error" in act) {
    return NextResponse.json({ message: act.error, success: false }, { status: act.status });
  }
  if (typeof body.suspend !== "boolean") {
    return NextResponse.json({ message: "suspend must be true or false", success: false }, { status: 422 });
  }
  // ponytail: one write budget for every staff change (tier, suspend, hold release).
  const limited = await rateLimited(`staff-tier:${session.login.toLowerCase()}`, LIMITS.staffTier);
  if (limited) return limited;
  const verb = body.suspend ? "suspend" : "unsuspend";
  return forward(
    await keysApi(`/v1/admin/accounts/${encodeURIComponent(act.owner)}/${verb}`, {
      method: "POST",
      body: JSON.stringify({ reason: act.reason, updated_by: `gh:${session.login.toLowerCase()}` }),
    })
  );
}
