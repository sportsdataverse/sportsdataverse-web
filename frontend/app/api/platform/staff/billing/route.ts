import { NextResponse } from "next/server";
import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";
import { LIMITS, rateLimited } from "@lib/routeLimit";
import { holdRelease } from "@lib/staff";

/**
 * Staff: billing follow-ups. `GET ?view=holds` lists subscriptions held by a refund or a
 * dispute, `GET ?view=unlinked` the paid events for a customer the API never stored
 * (sdv-db `GET /v1/admin/billing/holds|unlinked`). `POST { subscription_id, reason,
 * force? }` releases a hold (`POST /v1/admin/billing/holds/{id}/release`), recorded
 * under the signed-in staff login, never for the staff member's own `gh:` account. Nothing
 * here calls Stripe.
 */
const VIEWS = ["holds", "unlinked"];

export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const view = new URL(req.url).searchParams.get("view") ?? "";
  if (!VIEWS.includes(view)) {
    return NextResponse.json({ message: "view must be holds or unlinked", success: false }, { status: 422 });
  }
  return forward(await keysApi(`/v1/admin/billing/${view}`));
}

export async function POST(req: Request) {
  const { session, deny } = await requireStaffApp();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  const id = typeof body?.subscription_id === "string" ? body.subscription_id : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!/^[A-Za-z0-9_]{1,255}$/.test(id) || reason.length < 3 || reason.length > 500) {
    return NextResponse.json(
      { message: "Give the subscription and a reason (3 to 500 characters).", success: false },
      { status: 422 }
    );
  }
  const limited = await rateLimited(`staff-tier:${session.login.toLowerCase()}`, LIMITS.staffTier);
  if (limited) return limited;
  const holds = await keysApi("/v1/admin/billing/holds");
  if (!holds.ok) return forward(holds);
  const may = holdRelease(await holds.json().catch(() => null), id, session.login);
  if ("error" in may) return NextResponse.json({ message: may.error, success: false }, { status: may.status });
  return forward(
    await keysApi(`/v1/admin/billing/holds/${id}/release`, {
      method: "POST",
      body: JSON.stringify({
        reason,
        force: body.force === true,
        updated_by: `gh:${session.login.toLowerCase()}`,
      }),
    })
  );
}
