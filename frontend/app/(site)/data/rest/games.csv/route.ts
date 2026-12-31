import { restCsv } from "@lib/restReport";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.has("detail") && (params.getAll("detail").length !== 1 || params.get("detail") !== "pairs"))
    return new Response("Choose one supported report.", {status:400});
  const data = restCsv(params);
  if (!data) return new Response("No matching games.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": params.has("detail") ? 'attachment; filename="sdv-nba-rest-pairs.csv"' : 'attachment; filename="sdv-nba-rest.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
