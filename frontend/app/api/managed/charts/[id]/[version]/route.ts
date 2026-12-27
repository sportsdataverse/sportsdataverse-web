import { managedEmbed } from "@lib/managedEmbed";
import { managedStore } from "@lib/managedStore";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  return managedEmbed(req, await params, managedStore());
}

export const OPTIONS = GET;
