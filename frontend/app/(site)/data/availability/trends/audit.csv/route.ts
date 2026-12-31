import { trendCsv } from "@lib/coverageTrendExport";

export function GET(request: Request) {
  const data = trendCsv(new URL(request.url).searchParams);
  if (!data) return new Response("No matching trend records.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-field-trends.csv"',
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  } });
}
