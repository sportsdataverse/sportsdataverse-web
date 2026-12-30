import { similarityDownload } from "@lib/teamSimilarity";

export function GET(request: Request) {
  const result = similarityDownload(new URL(request.url).searchParams);
  if (!result) return new Response("Choose an eligible team and comparison.", { status: 400 });
  return new Response(result.data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + result.name + '"',
    "X-Content-Type-Options": "nosniff",
  } });
}
