import { rematchesCsv } from "@lib/teamRematches";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = rematchesCsv(params);
  if (!data) return new Response("Choose a valid selection with rematches.", { status: 400 });
  const file = params.has("detail") ? "opponents" : "pairs";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-rematches-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
