import { frontierCsv } from "@lib/benchmarkFrontier";

export function GET(request: Request) {
  const data = frontierCsv(new URL(request.url).searchParams);
  if (!data) return new Response("Choose a valid team, season and measure pair.", { status: 400 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="nba-trade-offs.csv"',
    "X-Content-Type-Options": "nosniff",
  } });
}
