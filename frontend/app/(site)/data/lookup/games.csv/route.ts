import { gameExport, lookupDownload } from "@lib/publicLookupCsv";

export function GET(request: Request) {
  return lookupDownload(gameExport(new URL(request.url).searchParams), "games");
}
