"use client";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@components/ui/button";
import { layout, publication, type Publication } from "@lib/publication";
import { publicCharts } from "@lib/publicCharts";
export default function PublicationExport() {
  const [cfg, edit] = useState<Publication>({
    dataset: publicCharts[1].id,
    width: 1800,
    height: 1120,
    dpi: 300,
    view: "chart",
    format: "pdf",
    font: "sans-serif",
    color: "#1663aa",
  });
  const [message, report] = useState("");
  const [busy, wait] = useState(false);
  const display = publication.safeParse(cfg).success ? layout(cfg) : null;
  const field = "block w-full rounded border bg-background p-2";
  async function download() {
    wait(true);
    report("");
    try {
      const res = await fetch("/api/account/publication", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cfg),
      });
      if (!res.ok) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = cfg.dataset + "-" + cfg.view + "." + cfg.format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      report("Unable to verify this export. Check your plan and settings.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="space-y-3 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Publication exports
      </summary>
      <p>
        Use an approved public snapshot. PNG and PDF use the selected
        resolution. PDF embeds a lossless image. SVG keeps scalable text and
        marks.
      </p>
      <fieldset className="grid min-w-0 gap-4 md:grid-cols-2" disabled={busy}>
        <div className="grid grid-cols-2 gap-3">
          {Object.entries({
            dataset: publicCharts.map((c) => c.id),
            view: ["chart", "table"],
            format: ["svg", "png", "pdf"],
            font: ["sans-serif", "serif", "monospace"],
            dpi: ["96", "150", "300"],
          }).map(([key, options]) => (
            <label
              className={
                "capitalize " + (key === "dataset" ? "col-span-2" : "")
              }
              key={key}
            >
              {key}
              <select
                className={field}
                value={cfg[key as keyof Publication]}
                onChange={(e) =>
                  edit({
                    ...cfg,
                    [key]:
                      key === "dpi" ? Number(e.target.value) : e.target.value,
                  })
                }
              >
                {options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          {(["width", "height"] as const).map((k) => (
            <label key={k} className="capitalize">
              {k} (px)
              <input
                className={field}
                type="number"
                max={3200}
                value={cfg[k]}
                onChange={(e) => edit({ ...cfg, [k]: Number(e.target.value) })}
              />
            </label>
          ))}
          <label>
            Series color{" "}
            <input
              type="color"
              value={cfg.color}
              onChange={(e) => edit({ ...cfg, color: e.target.value })}
            />
          </label>
          <Button onClick={download} disabled={!display}>
            Download {cfg.format.toUpperCase()}
          </Button>
        </div>
        {display ? (
          <Image
            alt={display.desc}
            width={cfg.width}
            height={cfg.height}
            unoptimized
            className="w-full"
            src={
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(display.svg)
            }
          />
        ) : (
          <p>
            Use 640–3200 px width and 480–3200 px height with an aspect ratio
            from 0.75 to 2.
          </p>
        )}
      </fieldset>
      <p role="status">{message}</p>
    </details>
  );
}
