import { selectedStore } from "./selection.ts";

/** Only the in-process synthetic suite can enter this path. No email, IP,
 * sessions, webhook deliveries or invitation credentials leave the harness. */
export async function fixtureIntake(req: Request, source: "join" | "survey"): Promise<Response | null> {
  if (process.env.SDV_SITE_STORE === undefined) return null;
  if (process.env.SDV_NEON_ACCOUNT_PORT !== undefined) {
    // Integrated mode must never fall back to the single-actor unit fixture.
    const { syntheticAccounts } = await import("./account.ts");
    const token = req.headers.get("authorization")?.match(/^Bearer (session_[A-Za-z0-9_-]{43})$/)?.[1];
    if (!token) return new Response(null, { status: 401 });
    const body = await req.json().catch(() => null);
    if (!body?.answers || Object.keys(body).some(k => k !== "answers")) {
      return new Response(null, { status: 400 });
    }
    try {
      await syntheticAccounts().submit(token, source, body.answers);
      return Response.json({ synthetic: true }, { status: 201 });
    } catch {
      return new Response(null, { status: 403 });
    }
  }
  const actor = process.env.SDV_NEON_FIXTURE_ACTOR;
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.VERCEL ||
    !actor ||
    !/^fixture-[0-9a-f]{32}$/.test(actor)
  ) {
    return new Response(null, { status: 503 });
  }
  const body = await req.json().catch(() => null);
  if (!body || body.email !== actor + "@example.invalid" || !body.answers) {
    return new Response(null, { status: 400 });
  }
  try {
    const store = await selectedStore();
    if (!store) return new Response(null, { status: 503 });
    await store.submit(actor, source, body.answers);
    return Response.json({ synthetic: true }, { status: 201 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
