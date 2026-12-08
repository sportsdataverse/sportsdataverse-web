import { NextResponse } from "next/server";
import { isFlagOn } from "@lib/flagGate";
import { audience } from "@lib/flags";
import { isHttpsBase } from "@lib/platform/auth";

/**
 * The public Data API spec for /api-docs, behind the `api_docs` flag (ACC-2026-0161).
 *
 * sdv-db's `/openapi.json` is already the public cut: customer routes only, without
 * admin, key-management, ingest or site-only routes. It still needs a key, which stays
 * here. Read scope is enough, so the read key is preferred. The admin-key fallback
 * gets the same document: sdv-db serves the public cut to every scope and keeps the
 * full spec on the admin-only /openapi/internal.json.
 */

const BASE = process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org";

export async function GET() {
  if (!(await isFlagOn("api_docs"))) {
    return NextResponse.json({ message: "not found", success: false }, { status: 404 });
  }
  const key = process.env.SDV_DATA_READ_KEY || process.env.SDV_DATA_ADMIN_KEY; // "" is unset too
  if (!key || !isHttpsBase(BASE)) {
    return NextResponse.json({ message: "data api key not configured", success: false }, { status: 503 });
  }
  try {
    const upstream = await fetch(`${BASE}/openapi.json`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { message: "spec unavailable", success: false },
        { status: 502 }
      );
    }
    // Shared caching only once the flag is on for everyone: a gated answer is per viewer.
    const shared = audience("api_docs").everyone;
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": shared ? "public, max-age=600, s-maxage=3600" : "private, max-age=600",
      },
    });
  } catch {
    return NextResponse.json({ message: "data api unreachable", success: false }, { status: 502 });
  }
}
