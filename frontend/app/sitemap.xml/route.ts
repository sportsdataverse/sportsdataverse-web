import generateSitemap from "@lib/sitemap";

// Prerendered once per build; Vercel's filesystem is read-only at request time.
export const dynamic = "force-static";

export async function GET() {
  return new Response(await generateSitemap(), { headers: { "Content-Type": "application/xml" } });
}
