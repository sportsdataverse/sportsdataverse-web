import { NextResponse } from "next/server";
import { isHttpsBase, requireMemberApp } from "@lib/platform/auth";

/**
 * Member-gated pass-through for the Data API's full OpenAPI schema: every route,
 * admin, key-management and ingest ones included (sdv-db `/openapi/internal.json`,
 * ACC-2026-0161). The key stays server-side and the spec only reaches signed-in org
 * members; customers read the public cut through /api/openapi on /api-docs. The
 * upstream body (~6 MB) is streamed rather than parsed: this route never inspects
 * it, so there's no reason to buffer it into the function.
 *
 * The full spec needs an admin-scope key: SDV_DATA_ADMIN_KEY (the admin views' key),
 * else SDV_KEYS_ADMIN_KEY.
 */

const BASE = process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org";

export async function GET() {
  const { deny } = await requireMemberApp();
  if (deny) return deny;
  const key = process.env.SDV_DATA_ADMIN_KEY || process.env.SDV_KEYS_ADMIN_KEY; // "" is unset too
  if (!key) {
    return NextResponse.json(
      { message: "data api key not configured", success: false },
      { status: 503 }
    );
  }
  if (!isHttpsBase(BASE)) {
    return NextResponse.json(
      { message: "SDV_DATA_API_URL must be https", success: false },
      { status: 503 }
    );
  }
  try {
    const upstream = await fetch(`${BASE}/openapi/internal.json`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { message: "spec unavailable", success: false },
        { status: upstream.status === 200 ? 502 : upstream.status }
      );
    }
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "content-type": "application/json",
        // Per-viewer cache: the spec only changes when the API redeploys, and
        // re-fetching 6 MB on every page view helps nobody.
        "cache-control": "private, max-age=600",
      },
    });
  } catch {
    return NextResponse.json(
      { message: "data api unreachable", success: false },
      { status: 502 }
    );
  }
}
