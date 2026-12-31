import { tripsCsv } from "@lib/teamTrips";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = tripsCsv(params);
  if (!data) return new Response("Choose a valid schedule with matching runs.", { status: 400 });
  const file = params.get("detail") === "pairs" ? "pairs" : params.has("detail") ? "games" : "runs";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-trips-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
