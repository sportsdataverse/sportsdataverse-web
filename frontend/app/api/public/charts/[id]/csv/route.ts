import { chartCsv } from "@lib/chartEmbed";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return chartCsv(request, (await params).id);
}
