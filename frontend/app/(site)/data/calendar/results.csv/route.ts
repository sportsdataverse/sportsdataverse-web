import { calendarCsv } from "@lib/gameCalendar";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = calendarCsv(params);
  if (!data) return new Response("Choose a valid calendar report.", { status: 400 });
  const file = params.has("detail") ? "games" : "days";
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-calendar-' + file + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
