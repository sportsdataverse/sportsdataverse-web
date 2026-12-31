import { cohortDownload } from "@lib/fixedCohort";

export function GET(request: Request) {
  const data = cohortDownload(new URL(request.url).searchParams);
  if (!data) return new Response("Choose a valid cohort and a reference within it.", { status: 400 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="nba-cohort-scores.csv"',
    "X-Content-Type-Options": "nosniff",
  } });
}
