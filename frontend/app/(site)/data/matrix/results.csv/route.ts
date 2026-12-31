import { matrixCsv } from "@lib/teamMatrix";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = matrixCsv(params);
  if (!data) return new Response("Choose a valid matrix report.", { status: 400 });
  const file = params.get("detail") === "influence" ? "influence" : params.has("detail") ? "meetings" : "matchups";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-matrix-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
