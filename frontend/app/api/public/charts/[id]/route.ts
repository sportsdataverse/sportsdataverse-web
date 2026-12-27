import { publicChartGet } from "@lib/renderEmbed";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return publicChartGet(request, (await params).id);
}
