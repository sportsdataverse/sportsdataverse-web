import { publicRelease } from "@lib/publicRelease";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  return publicRelease((await params).file);
}
