import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";

/** Staff: the tier-change audit trail, newest first (sdv-db `GET /v1/admin/tier-changes`). */
const PARAMS = ["owner", "before_id", "limit"];

export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const src = new URL(req.url).searchParams;
  const qs = new URLSearchParams();
  for (const p of PARAMS) {
    const v = src.get(p);
    if (v) qs.set(p, v);
  }
  return forward(await keysApi(`/v1/admin/tier-changes?${qs}`));
}
