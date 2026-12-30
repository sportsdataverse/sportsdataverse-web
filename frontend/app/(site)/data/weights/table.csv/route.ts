import { weightsDownload } from "@lib/teamWeights";

export function GET(request: Request) {
  const result = weightsDownload(new URL(request.url).searchParams);
  if (!result) return new Response("Choose a valid team sample and at least one weight.", { status: 400 });
  return new Response(result.data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + result.name + '"',
    "X-Content-Type-Options": "nosniff",
  } });
}
