import { SENT_MESSAGE, publicError, signupEnabled } from "@lib/accountApi";
import { canonicalEmail, emailOwner, mailKey, normalizeEmail } from "@lib/accountEmail";
import { sendEmail } from "@lib/email";
import { createMagicToken, ensureMagicIndex, magicLinkEmail } from "@lib/magicLink";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";

let indexReady: Promise<void> | null = null;

/**
 * Email a one-use sign-in link (lib/magicLink.ts). The reply is the same for
 * every address, account or not; mail goes to the canonical address only.
 * Throttled per IP, per address and site-wide, on top of the #146 Origin
 * check. The limits fail open when Mongo is slow or down (lib/routeLimit.ts).
 */
export async function POST(req: Request) {
  if (!signupEnabled()) return Response.json({ ok: false, message: "Not found." }, { status: 404 });
  const raw = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const email = normalizeEmail(raw?.email);
  if (!email) return Response.json({ ok: false, message: "Enter a valid email address." }, { status: 422 });
  const owner = emailOwner(email);
  const limited =
    (await rateLimited(`magicIp:${clientIp(req)}`, LIMITS.magicIp)) ??
    (await rateLimited(`magicTo:${mailKey(owner)}`, LIMITS.magicTo)) ??
    (await rateLimited("magicAll", LIMITS.magicAll));
  if (limited) return limited;

  const from = process.env.RESEND_FROM;
  const apiKey = process.env.RESEND_API_KEY;
  const unavailable = publicError(503);
  if (!from || !apiKey) return Response.json({ ok: false, message: unavailable.message }, { status: 503 });
  try {
    const { connectToDatabase } = await import("@lib/mongodb");
    const { db } = await connectToDatabase();
    indexReady ??= ensureMagicIndex(db).catch((e) => {
      indexReady = null;
      throw e;
    });
    await indexReady;
    const to = canonicalEmail(email);
    const token = await createMagicToken(db, owner, to);
    const url = new URL("/signin/email", process.env.NEXTAUTH_URL ?? "https://www.sportsdataverse.org");
    url.searchParams.set("token", token);
    await sendEmail({ from, to, ...magicLinkEmail(url.toString()) }, { apiKey });
  } catch (e) {
    // only the part before the first colon ("Resend 422"): a provider body can echo the address
    console.warn(`magic link not sent: ${(e as Error).message.split(":")[0]}`);
    return Response.json({ ok: false, message: unavailable.message }, { status: 503 });
  }
  return Response.json({ ok: true, message: SENT_MESSAGE }, { status: 202 });
}
