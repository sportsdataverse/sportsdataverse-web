"use client";

import { useState } from "react";
import type { PublicRelease } from "@lib/publicQuality";
import { releaseLinks } from "@lib/qualityView";
import { textLink } from "./PublicDataPage";

type Change = {
  prior: number | null; delta: number | null; percent: number | null;
  gap: number | null; age: number | null; flags: string;
};

// Reuse the verifier’s release objects. The audit is in the same snapshot order.
export default function AuditHistory({ files, changes }: { files: PublicRelease[]; changes: Change[] }) {
  const [visible, setVisible] = useState(false);
  return <details onToggle={event => setVisible(event.currentTarget.open)}>
    <summary className="cursor-pointer py-3 font-semibold">Inspect publication history</summary>
    {visible && <ul className="divide-y text-sm tabular-nums">{files.map((r, index) => {
      const { prior, delta, percent, gap, age, flags } = changes[index];
      return <li className="py-3" key={r.slug + r.year}>
        <strong>{r.name} · {r.year}</strong> · {r.rows.toLocaleString("en-US")} rows
        <p>{prior === null ? "No earlier release listed" :
          <>From {prior} · Row change {delta} ({percent === null ? "Unavailable" :
            Number(percent.toFixed(2)) + "%"}) · Intervening seasons {gap}</>}</p>
        <p>Age at snapshot in days · {age ?? "Unknown"} · Flags · {flags}</p>
        <a className={textLink + " inline-flex min-h-11 items-center"}
          href={releaseLinks(r).path + "#verify-title"}>Inspect {r.file}</a>
      </li>;
    })}</ul>}
  </details>;
}
