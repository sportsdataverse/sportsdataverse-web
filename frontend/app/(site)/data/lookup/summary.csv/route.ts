import { summaryExport, lookupDownload } from "@lib/publicLookupCsv";

export function GET(request: Request) {
  return lookupDownload(summaryExport(new URL(request.url).searchParams), "summary");
}
