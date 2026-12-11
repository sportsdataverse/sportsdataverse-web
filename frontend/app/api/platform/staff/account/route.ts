import { NextResponse } from "next/server";
import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";

/**
 * Staff: one account's page (sdv-db `GET /v1/admin/accounts/{owner}`): the account, its
 * keys, subscriptions, tier changes, suspensions, sign-ins and recent requests.
 * `?owner=` rather than a path segment: an email owner carries `:` and `@`.
 */
export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const owner = (new URL(req.url).searchParams.get("owner") ?? "").trim().toLowerCase();
  // Read-only, so any stored owner string may be looked up; "." and ".." would walk the URL.
  if (!owner || owner.length > 320 || owner === "." || owner === "..") {
    return NextResponse.json({ message: "owner is required", success: false }, { status: 422 });
  }
  return forward(await keysApi(`/v1/admin/accounts/${encodeURIComponent(owner)}`));
}
