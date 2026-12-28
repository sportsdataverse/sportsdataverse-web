"use client";
import Image from "next/image";
import { useState } from "react";
import { graphic, social, type Social } from "@lib/socialGraphic";
import { publicCharts } from "@lib/publicCharts";
import { Button } from "@components/ui/button";
export default function SocialGraphic() {
  const [draft, edit] = useState<Social>({
    dataset: publicCharts[1].id,
    headline: "Who controlled the boards?",
    shape: "square",
    accent: "#32b6af",
  });
  const [reviewed, review] = useState(false);
  const [status, report] = useState("");
  const view = social.safeParse(draft).success ? graphic(draft) : null;
  function update(fields: Partial<Social>) {
    review(false);
    report("");
    edit({ ...draft, ...fields });
  }
  async function download() {
    try {
      const res = await fetch("/api/account/social", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = draft.dataset + "-" + draft.shape + ".png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      report("PNG downloaded. Nothing was posted.");
    } catch {
      report("Download unavailable. Check access and the selected release.");
    }
  }
  const field = "block w-full rounded border bg-background p-2";
  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Social graphics
      </summary>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="space-y-3">
          <label>
            Headline
            <input
              className={field}
              value={draft.headline}
              maxLength={96}
              onChange={(e) => update({ headline: e.target.value })}
            />
          </label>
          <label>
            Public release
            <select
              className={field}
              value={draft.dataset}
              onChange={(e) => update({ dataset: e.target.value })}
            >
              {publicCharts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Dimensions
            <select
              className={field}
              value={draft.shape}
              onChange={(e) =>
                update({
                  shape: e.target.value === "portrait" ? "portrait" : "square",
                })
              }
            >
              <option value="square">1080 × 1080</option>
              <option value="portrait">1080 × 1350</option>
            </select>
          </label>
          <label className="block">
            Team accent{" "}
            <input
              type="color"
              value={draft.accent}
              onChange={(e) => update({ accent: e.target.value })}
            />
          </label>
          <label className="block">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => review(e.target.checked)}
            />{" "}
            I reviewed the headline, data and source.
          </label>
          <Button onClick={download} disabled={!view || !reviewed}>
            Download PNG
          </Button>
          <p role="status">{status}</p>
        </div>
        {view ? (
          <Image
            alt={view.desc}
            src={
              "data:image/svg+xml;charset=utf-8," + encodeURIComponent(view.svg)
            }
            width={1080}
            height={view.height}
            unoptimized
            className="h-auto w-full"
          />
        ) : (
          <p>Enter a plain text headline.</p>
        )}
      </div>
    </details>
  );
}
