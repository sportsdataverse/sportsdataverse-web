import { standingsCsv } from "@lib/standings";

export function GET(request: Request) {
  const data = standingsCsv(new URL(request.url).searchParams);
  if (!data) return new Response("Choose a valid cutoff and a qualifying sample.", { status: 400 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-nba-standings.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
