import { createHash } from "node:crypto";
import { assets } from "./publicSql.ts";

// Public GitHub downloads redirect across origins. Buffer these tiny assets
// once so the browser needs neither cross-origin range support nor an API key.
export async function publicRelease(file: string, fetchImpl = fetch) {
  const asset = assets.find(a => a.file === file);
  if (!asset) return new Response(null, { status: 404 });
  try {
    const response = await fetchImpl(asset.url, { signal: AbortSignal.timeout(12000), credentials: "omit" });
    if (response.status !== 200 || Number(response.headers.get("content-length")) > 400000) throw new Error();
    const data = await response.arrayBuffer();
    if (data.byteLength > 400000 || createHash("sha256").update(new Uint8Array(data)).digest("hex") !== asset.digest) {
      throw new Error();
    }
    return new Response(data, { headers: {
      "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=3600",
      "Content-Disposition": "attachment", "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return new Response(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
