import { releaseAudit } from "@lib/releaseAudit";
import { releases } from "@lib/publicQuality";
import { csv } from "@lib/csvRows";

export function GET() {
  return new Response(csv(releaseAudit(releases)), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="release-audit.csv"',
    "X-Content-Type-Options": "nosniff",
  } });
}
