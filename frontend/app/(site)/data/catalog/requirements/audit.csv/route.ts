import { requirementsCsv } from "@lib/catalogRequirements";

export function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const data = requirementsCsv(query);
  if (!data) return new Response("Select valid requirements and at least one release.", { status: 400 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": query.has("detail") ? 'attachment; filename="field-counts.csv"' : 'attachment; filename="file-audit.csv"',
    "X-Content-Type-Options": "nosniff",
  } });
}
