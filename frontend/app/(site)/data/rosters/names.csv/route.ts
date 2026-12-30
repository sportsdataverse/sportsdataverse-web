import { rosterCsv } from "@lib/rosterComparison";

export function GET(request: Request) {
  const data = rosterCsv(new URL(request.url).searchParams);
  if (!data) return new Response("No matching roster names.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-roster-names.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
