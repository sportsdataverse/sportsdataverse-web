import getRSS from "@lib/generateRSS";

// Prerendered once per build; Vercel's filesystem is read-only at request time.
export const dynamic = "force-static";

export function GET() {
  return new Response(getRSS(), { headers: { "Content-Type": "application/xml" } });
}
