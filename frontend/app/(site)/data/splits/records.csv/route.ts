import { splitsCsv } from "@lib/scoringSplits";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = splitsCsv(params);
  if (!data) return new Response("Choose a valid period with matching results.", { status: 400 });
  const file = params.has("detail") ? "games" : "summary";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-splits-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
