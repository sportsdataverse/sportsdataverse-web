import { historyCsv } from "@lib/rankHistory";

export function GET(request: Request) {
  const data = historyCsv(new URL(request.url).searchParams);
  if (!data) return new Response("Choose an available rank history.", { status: 400 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-rank-history.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
