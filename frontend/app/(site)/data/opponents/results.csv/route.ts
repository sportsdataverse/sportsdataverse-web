import { opponentsCsv } from "@lib/commonOpponents";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = opponentsCsv(params);
  if (!data) return new Response("Choose two different teams and a matching sample.", { status: 400 });
  const file = params.has("detail") ? "games" : "opponents";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-common-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
