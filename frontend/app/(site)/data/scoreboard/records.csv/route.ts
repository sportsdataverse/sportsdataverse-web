import { dailyCsv } from "@lib/dailyScores";

export function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const data = dailyCsv(search);
  if (!data) return new Response("Choose a valid date and game selection.", { status: 400 });
  const range = search.has("detail") ? "calendar" : "games";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-scoreboard-' + range + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
