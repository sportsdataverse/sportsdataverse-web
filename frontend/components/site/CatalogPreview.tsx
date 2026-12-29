"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";

type Props = { heading?: "h3" | "h4"; label: string; rows: Record<string, string | number>[] };

// The archive projects every row onto the same approved fields. Keep this short
// preview readable without JavaScript and load sdvtables when someone wants its tools.
export default function CatalogPreview({ heading: Heading = "h4", label, rows }: Props) {
  const [Interactive, setInteractive] = useState<typeof import("./ResultTable").default | null>(null);
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  if (!rows.length) return <p>No preview rows available.</p>;
  const fields = Object.keys(rows[0]);

  async function toggle() {
    if (Interactive) return setInteractive(null);
    setStatus("loading");
    try {
      const { default: ResultTable } = await import("./ResultTable");
      setInteractive(() => ResultTable);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Heading className="font-semibold">{label}</Heading>
      <button type="button" className={buttonVariants({ variant: "outline", className: "min-h-11" })}
        disabled={status === "loading"} onClick={toggle}>
        {Interactive ? "Show plain table" : status === "loading" ? "Loading tools…" : "Search and sort"}
      </button>
    </div>
    {status === "error" && <p role="status">Could not load search and sort. Try again or read the table below.</p>}
    {Interactive ? <Interactive rows={rows} /> :
      <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-lg border focus-visible:outline-2">
        <table className="w-full text-left text-sm tabular-nums">
          <caption className="sr-only">{label}</caption>
          <thead className="bg-muted">
            <tr>{fields.map(field => <th key={field} scope="col" className="px-3 py-2">{field}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, index) => <tr key={index} className="border-t">
              {fields.map(field => <td key={field} className="px-3 py-2">{row[field]}</td>)}
            </tr>)}
          </tbody>
        </table>
      </div>}
  </div>;
}
