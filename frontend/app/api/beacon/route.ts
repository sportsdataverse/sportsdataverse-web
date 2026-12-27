import { NextResponse } from "next/server";
import { requireMemberApp } from "@lib/platform/auth";
import { ingestReady, sendBatch } from "@lib/platform/ingest";
import { LIMITS, memberSubject, rateLimited } from "@lib/routeLimit";

/** Forwards platform beacon batches to the Data API ingest (fail-open). */
export async function POST(req: Request) {
  const { session, deny } = await requireMemberApp();
  if (deny) return deny;
  const limited = await rateLimited(`beacon:${memberSubject(session.login, req)}`, LIMITS.beacon);
  if (limited) return limited;
  if (!ingestReady()) return NextResponse.json({ success: false }, { status: 503 });
  await req.text().then(sendBatch).catch(() => {});
  return NextResponse.json({ success: true }, { status: 202 });
}
