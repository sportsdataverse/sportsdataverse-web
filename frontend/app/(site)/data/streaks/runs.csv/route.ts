import { streakCsv } from "@lib/streaks";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = streakCsv(params);
  if (!data) return new Response("Choose a valid streak and filters.", { status: 400 });
  const file = params.has("detail") ? "games" : "runs";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-streak-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
