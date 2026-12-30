import { gameExport } from "@lib/publicLookupCsv";

export function GET(request: Request) {
  const data = gameExport(new URL(request.url).searchParams);
  if (!data) return new Response("No games match these filters.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-nba-games.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
