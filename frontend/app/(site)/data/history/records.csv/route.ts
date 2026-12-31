import { historyCsv } from "@lib/rankHistory";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = historyCsv(params);
  if (!data) return new Response("Choose an available rank history.", { status: 400 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": params.has("detail") ? 'attachment; filename="sdv-rank-runs.csv"' : 'attachment; filename="sdv-rank-history.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
