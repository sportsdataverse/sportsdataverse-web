import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";

/**
 * Staff: the sign-in log (sdv-db `GET /v1/admin/signins`), newest first. One row per
 * attempt sdv-db recorded (a failed GitHub sign-in never reaches the site): who, how (GitHub, Google, email link, password), whether it worked, and the
 * network it came from (never the full address).
 */
const PARAMS = ["method", "ok", "before_id", "limit"];

export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const src = new URL(req.url).searchParams;
  const qs = new URLSearchParams();
  for (const p of PARAMS) {
    const v = src.get(p);
    if (v) qs.set(p, v);
  }
  return forward(await keysApi(`/v1/admin/signins?${qs}`));
}
