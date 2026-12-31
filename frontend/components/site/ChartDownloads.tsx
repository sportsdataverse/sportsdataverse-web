"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@components/ui/button";
import { companion, publicationBundle, rasterize } from "@lib/chartPublication";
import type { Chart, ChartLook, PlotRow } from "@lib/chartStudio";

type Props = { chart: Chart; look: ChartLook; plotted: PlotRow[]; summary: string };
type Format = "svg" | "png" | "tar";

export default function ChartDownloads({ chart, look, plotted, summary }: Props) {
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  const [description, edit] = useState(summary);
  async function download(format: Format) {
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    report("");
    try {
      // All three downloads require an authorized SVG for this exact selection.
      const response = await fetch("/api/account/chart", {
        signal: controller.signal, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format:"svg", chart, look }),
      });
      if (!response.ok) return report((await response.json()).message);
      if (!response.headers.get("content-type")?.startsWith("image/svg+xml")) throw Error("Unexpected chart response.");
      const svg = await response.blob();
      if (controller.signal.aborted) return;
      let file = svg;
      const revision = crypto.randomUUID();
      if (format !== "svg") {
        const { png, status } = await rasterize(svg,chart,look,plotted);
        if (controller.signal.aborted) return;
        file = png;
        report(status);
        if (format === "tar") {
          const { data, citation } = companion(chart,look,plotted,revision,description);
          file = publicationBundle(revision,png,data,citation + "\n\n" + status);
        }
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = [chart.query.league,chart.query.table,revision].join("-") + "." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch { if (!controller.signal.aborted) report("Export failed. Try SVG or retry later."); }
    finally { setPending(false); }
  }
  return <div className="space-y-3">
    <label className="grid gap-1">Image description for citation
      <textarea className="w-full min-w-0 rounded-md border bg-background p-2" value={description}
        rows={5} maxLength={2400} disabled={pending} onChange={e => edit(e.target.value)}/>
    </label>
    <p>The TAR bundle includes a PNG, plotted CSV and citation under one revision ID.
      Check team labels, filters and descriptions before sharing.</p>
    <div className="flex flex-wrap gap-2">
      {(["svg","png","tar"] as const).map(format =>
        <Button type="button" className="min-h-11" key={format} disabled={pending} variant="outline"
          onClick={() => download(format)}>{format === "tar" ? "Download bundle" : "Export " + format.toUpperCase()}</Button>)}
    </div>
    <p role="status">{pending ? "Preparing download…" : message}</p>
  </div>;
}
