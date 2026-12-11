import { NextResponse } from "next/server";
import { requireStaffApp } from "@lib/platform/auth";
import { keysApi } from "@lib/platform/keys-server";
import { forward } from "@lib/platform/orch";

/**
 * Staff: sdv-db's named queries. No `name`: the list (`GET /v1/admin/queries`). With one:
 * a page of its rows (`GET /v1/admin/queries/{name}`), as JSON or, with `format=csv`, as a
 * file. The SQL lives in sdv-db; a caller picks a name from its list and never sends any.
 */
const NAME = /^[a-z0-9_]{1,64}$/; // a file stem in sdv-db; nothing that could walk the URL
const PARAMS = ["days", "limit", "offset", "format"];

export async function GET(req: Request) {
  const { deny } = await requireStaffApp();
  if (deny) return deny;
  const src = new URL(req.url).searchParams;
  const name = src.get("name");
  if (name === null) return forward(await keysApi("/v1/admin/queries"));
  if (!NAME.test(name)) {
    return NextResponse.json({ message: "no such query", success: false }, { status: 422 });
  }
  const qs = new URLSearchParams();
  for (const p of PARAMS) {
    const v = src.get(p);
    if (v) qs.set(p, v);
  }
  const res = await keysApi(`/v1/admin/queries/${name}?${qs}`);
  // an error is JSON whatever was asked for; only a good CSV answer goes out as a file
  if (!res.ok || qs.get("format") !== "csv") return forward(res);
  return new Response(await res.text(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      "Cache-Control": "private, no-store", // a file of customer data
    },
  });
}
