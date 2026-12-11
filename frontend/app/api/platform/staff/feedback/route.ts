import { NextResponse } from "next/server";
import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";

/**
 * Staff: feedback. `GET` lists Data API customers' feedback (sdv-db
 * `GET /v1/admin/feedback`), or with `?source=gop` the Game on Paper feedback mirror
 * (`GET /v1/admin/gop-feedback`, status filter only). `PATCH { id, status }` moves one
 * piece of customer feedback (`PATCH /v1/admin/feedback/{id}`); the mirror is written
 * by Game on Paper and is read-only here.
 */
const PARAMS = ["status", "before_id", "limit"];
const STATUSES = ["new", "triaged", "in-progress", "resolved", "wont-do"];

export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const src = new URL(req.url).searchParams;
  const gop = src.get("source") === "gop";
  const qs = new URLSearchParams();
  for (const p of gop ? ["status"] : PARAMS) {
    const v = src.get(p);
    if (v) qs.set(p, v);
  }
  return forward(await keysApi(`/v1/admin/${gop ? "gop-feedback" : "feedback"}?${qs}`));
}

export async function PATCH(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  if (!Number.isSafeInteger(body?.id) || body.id < 1 || !STATUSES.includes(body?.status)) {
    return NextResponse.json(
      { message: `id and a status (${STATUSES.join(", ")}) are required`, success: false },
      { status: 422 }
    );
  }
  return forward(
    await keysApi(`/v1/admin/feedback/${body.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: body.status }),
    })
  );
}
