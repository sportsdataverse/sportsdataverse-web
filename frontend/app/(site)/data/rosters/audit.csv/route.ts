import { identityCsv } from "@lib/rosterIdentity";

export function GET(request: Request) {
  const data = identityCsv(new URL(request.url).searchParams);
  if (!data) return new Response("No matching roster audit.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-roster-audit.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
