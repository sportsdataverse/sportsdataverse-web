import { NextResponse } from "next/server";
import { finishIntake } from "@lib/intakeTiming";
import { fixtureIntake } from "@lib/neon/intake";
import { handleSurvey } from "@lib/join";
import { ensurePeopleIndexes } from "@lib/people";
import { ensureRateLimitIndex } from "@lib/rateLimit";
import { ensureResponseIndexes } from "@lib/responses";

let indexesReady: Promise<void> | null = null;

/** Identified questionnaire (name + email since 2026-09-25): no auth, rate-limited per IP inside handleSurvey. */
export async function POST(req: Request) {
  const fixture = await fixtureIntake(req, "survey");
  if (fixture) return fixture;
  const { connectToDatabase } = await import("@lib/mongodb");
  const { db } = await connectToDatabase();
  indexesReady ??= Promise.all([ensurePeopleIndexes(db), ensureRateLimitIndex(db), ensureResponseIndexes(db)])
    .then(() => undefined)
    .catch((e) => { indexesReady = null; throw e; });
  await indexesReady;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const raw = await req.json().catch(() => ({}));
  const start = performance.now();
  const result = await handleSurvey(raw, ip, {
    db,
    resendApiKey: process.env.RESEND_API_KEY,
    siteUrl: process.env.NEXTAUTH_URL ?? "https://www.sportsdataverse.org",
    log: () => console.warn("survey operation failed"),
  });
  await finishIntake(start, result.status);
  return NextResponse.json(result.body, { status: result.status });
}
