import { depthCsv } from "@lib/rosterDepth";
export function GET(request:Request) {
  const data = depthCsv(new URL(request.url).searchParams);
  if (!data) return new Response("Choose a valid roster pair and one download.", { status:400 });
  return new Response(data,{ headers:{
    "Content-Type":"text/csv; charset=utf-8",
    "Content-Disposition":'attachment; filename="sdv-depth.csv"',
    "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
  } });
}
