"use client";
import { useState } from "react";
import { historicalCards, drawCard } from "@lib/broadcastCard";
import type { Panel } from "@lib/history/read";
import { Button } from "@components/ui/button";

export default function BroadcastCard({ panel }: { panel: Panel }) {
  const cards = historicalCards(panel);
  const [selection, select] = useState("");
  const [color, tint] = useState("#28c4b7");
  const [preview, set] = useState<{ key: string; png: string }>();
  const [error, warn] = useState(false);
  const card = cards.find((c) => c.id === selection) ?? cards[0];
  const key = JSON.stringify([card, color]);
  return (
    <details className="min-w-0 space-y-3 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Broadcast stat card
      </summary>
      <p>
        Use a cited historical finding with up to two sources. Check
        redistribution rights and the source records before airing. Live data
        and projections are excluded.
      </p>
      {card ? (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-0 gap-1">
              Statistic
              <select
                className="max-w-full rounded border bg-background p-2"
                value={card.id}
                onChange={(e) => {
                  select(e.target.value);
                  set(undefined);
                }}
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Team accent
              <input
                type="color"
                value={color}
                onChange={(e) => {
                  tint(e.target.value);
                  set(undefined);
                }}
              />
            </label>
            <Button
              onClick={() => {
                warn(false);
                set(undefined);
                try {
                  const el = document.createElement("canvas");
                  drawCard(el, card, color);
                  set({ key, png: el.toDataURL("image/png") });
                } catch {
                  warn(true);
                }
              }}
            >
              Preview stat card
            </Button>
          </div>
          {error && <p role="alert">Unable to render this card.</p>}
          {preview?.key === key && (
            <figure className="space-y-2">
              <div
                role="img"
                aria-label={
                  card.label + " · " + card.value + " · " + card.attribution
                }
                className="aspect-video w-full rounded bg-muted bg-contain bg-no-repeat"
                style={{ backgroundImage: "url(" + preview.png + ")" }}
              />
              <figcaption>
                <a
                  className="underline"
                  download={"stat-" + card.id + ".png"}
                  href={preview.png}
                >
                  Download transparent PNG · 1920 × 1080
                </a>
              </figcaption>
            </figure>
          )}
        </>
      ) : (
        <p>No eligible historical finding.</p>
      )}
    </details>
  );
}
