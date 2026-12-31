import { marginsCsv } from "@lib/gameMargins";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = marginsCsv(params);
  if (!data) return new Response("Choose a valid margin sample with games.", { status: 400 });
  const file = params.get("detail") === "scenario" ? "scenario" : params.has("detail") ? "games" : "distribution";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-margins-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
