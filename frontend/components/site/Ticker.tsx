/**
 * The scoreboard ticker — the site's signature element. A slim broadcast-style
 * strip under the nav carrying true facts about the ecosystem. Server
 * component; the package count comes from a dated snapshot and the warehouse figures from
 * the snapshot /stats reads. A figure that does not load is left out, never guessed.
 */
import { tickerReads } from "@lib/tickerReads";
import { packageCaption } from "@lib/packageSnapshot";
import { tickerFacts } from "@lib/warehouseFigures";

export default async function Ticker() {
  const { packages, facts } = await tickerReads();
  const items = [
    ...(packages ? [packageCaption(packages)] : []),
    "R · Python · Node.js",
    ...tickerFacts(facts),
    "EPA · win probability · ratings models",
    "free and open since 2021",
  ];
  // Two identical halves so the marquee loops seamlessly (translateX(-50%)). Each half must be
  // wider than the viewport or a gap shows at the loop point: four facts are ~1050px, so a half
  // repeats the facts until it holds at least eight.
  const half = Array.from({ length: Math.ceil(8 / items.length) }, () => items).flat();
  const strip = [...half, ...half];
  // The 40s cycle was tuned for six facts per half; scale it with the half so the pace stays ~40 px/s.
  const duration = `${(40 * half.length) / 6}s`;
  return (
    <div className="overflow-hidden border-b border-border bg-card">
      <p className="sr-only">{items.join(" · ")}</p>
      <div
        aria-hidden="true"
        style={{ animationDuration: duration }}
        className="flex w-max animate-ticker gap-0 whitespace-nowrap py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground motion-reduce:animate-none"
      >
        {strip.map((item, i) => (
          <span key={i} className="flex items-center pl-5 after:ml-5 after:text-score after:content-['▪']">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
