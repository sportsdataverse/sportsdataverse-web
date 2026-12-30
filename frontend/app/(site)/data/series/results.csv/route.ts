import { seriesCsv } from "@lib/teamSeries";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = seriesCsv(params);
  if (!data) return new Response("Choose two different teams and a matching sample.", { status: 400 });
  const file = params.has("detail") ? "seasons" : "games";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-series-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
