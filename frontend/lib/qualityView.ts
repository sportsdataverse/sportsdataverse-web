import { SITE } from "./metadata.ts";
import type { PublicRelease } from "./publicQuality.ts";

export const fileLimitMiB = 32;
export const sidecarLimitKiB = 4;
export type CheckMethod = "file" | "paste" | "sidecar";

export function releaseLinks({ slug, year }: Pick<PublicRelease, "slug" | "year">) {
  const params = new URLSearchParams({ dataset: slug, season: String(year) });
  const path = "/data/quality?" + params;
  return {
    path, quality: SITE + path,
    catalog: "/data/catalog?" + params,
    coverage: "/data/availability?" + params,
  };
}

export function checksumLine({ sha256, file }: PublicRelease) {
  // sha256sum text mode uses two spaces between the digest and the public filename.
  return sha256 + "  " + file + "\n";
}
