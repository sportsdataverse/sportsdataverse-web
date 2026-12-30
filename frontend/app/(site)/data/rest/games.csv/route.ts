import { restCsv } from "@lib/restReport";

export function GET(request: Request) {
  const data = restCsv(new URL(request.url).searchParams);
  if (!data) return new Response("No matching games.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-nba-rest.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
