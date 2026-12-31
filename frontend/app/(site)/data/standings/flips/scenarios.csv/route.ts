import { flipCsv } from "@lib/standingFlips";
export function GET(request:Request) {
  const data = flipCsv(new URL(request.url).searchParams);
  if (!data) return new Response("Choose a valid scenario with matching rows.", { status:400 });
  return new Response(data,{ headers:{
    "Content-Type":"text/csv; charset=utf-8",
    "Content-Disposition":'attachment; filename="sdv-reversals.csv"',
    "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
  } });
}
