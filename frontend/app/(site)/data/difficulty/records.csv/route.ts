import { difficultyCsv } from "@lib/scheduleDifficulty";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = difficultyCsv(params);
  if (!data) return new Response("Choose a valid sample with matching games.", { status: 400 });
  const file = params.has("detail") ? "games" : "summary";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-difficulty-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
