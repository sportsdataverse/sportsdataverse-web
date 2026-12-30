import { relationshipsDownload } from "@lib/teamRelationships";

export function GET(request: Request) {
  const result = relationshipsDownload(new URL(request.url).searchParams);
  if (!result) return new Response("Choose a listed season, team, minimum and two different measures.", { status: 400 });
  return new Response(result.data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + result.name + '"',
    "X-Content-Type-Options": "nosniff",
  } });
}
