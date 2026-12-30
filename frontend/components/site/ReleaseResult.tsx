import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, textLink } from "./PublicDataPage";
import type { Check } from "@lib/qualityCheck";
import { releaseLinks } from "@lib/qualityView";

// Load verification and its result controls together on the first check.
export { verifyInput } from "@lib/qualityCheck";

const outline = buttonVariants({ variant: "outline", className: "min-h-11" });

export function Result({ result }: { result: Check }) {
  const { receipt, other } = result;
  const [copy, setCopy] = useState<"ready" | "pending" | "copied" | "manual">("ready");

  async function copyDigest() {
    setCopy("pending");
    try { await navigator.clipboard.writeText(receipt.observedSha256); setCopy("copied"); }
    catch { setCopy("manual"); }
  }

  function download() {
    const file = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = receipt.dataset + "-" + receipt.season + "-receipt.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
    {result.differentFilename && <p role="alert" className="font-semibold">
      This checksum line lists a different filename. Confirm the download before using it.
    </p>}
    {receipt.method !== "file" && <p>Only the checksum was compared. Choose a CSV to verify its contents.</p>}
    {receipt.result === "mismatch" && <p>{other
      ? <>This digest matches <a href={releaseLinks(other).path} className={textLink}>{other.name} · {other.year}</a>.
        {" "}<a href={receipt.source} className={textLink}>Get the selected {receipt.season} CSV</a>.</>
      : "Confirm the season and use the original CSV. Saving edits or changing line endings can change the digest."}</p>}
    <p className="break-all">{receipt.method === "file" ? "Calculated" : "Supplied"} SHA-256 · <code>{receipt.observedSha256}</code></p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={outline} onClick={download}>Download receipt</button>
      <button type="button" className={outline} disabled={copy === "pending"} onClick={copyDigest}>Copy observed SHA-256</button>
    </div>
    <p role="status">{copy === "copied" ? "Observed SHA-256 copied." : copy === "manual" ? "Select and copy the checksum." : ""}</p>
    {copy === "manual" && <input readOnly aria-label="Observed SHA-256 to copy" value={receipt.observedSha256}
      className={control + " min-h-11 max-sm:text-base"} onFocus={e => e.currentTarget.select()} />}
  </div>;
}
