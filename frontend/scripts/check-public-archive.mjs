import { archiveLinks } from "../lib/publicPackages.ts";

for (const url of archiveLinks) {
  const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw Error("Archive link failed (" + response.status + ") " + url);
}
