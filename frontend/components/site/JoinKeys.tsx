import { useMemo, useState, type ReactNode } from "react";
import { markers } from "@lib/csvProfile";
import { planJoin, type Plan } from "@lib/joinPlan";
import { csvSelect, KeySelect, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";

export default function JoinKeys({ left, right, children }: CsvSheets & {
  children: (plan: Plan | null, id: string) => ReactNode;
}) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [c, setC] = useState(1);
  const [d, setD] = useState(1);
  const [composite, setComposite] = useState(false);
  const [marker, setMarker] = useState("");
  const plan = useMemo(() => {
    if (composite && (a === c || b === d)) return null;
    return planJoin(left, right, composite ? [a, c] : [a], composite ? [b, d] : [b], marker);
  }, [left, right, a, b, c, d, composite, marker]);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Map the keys</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <KeySelect label="Left key" headers={left.headers} index={a} onSelect={setA} />
        <KeySelect label="Right key" headers={right.headers} index={b} onSelect={setB} />
      </div>
      {left.headers.length > 1 && right.headers.length > 1 && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={composite} onChange={e => setComposite(e.target.checked)} />
        Match a second field too
      </label>}
      {composite && <div className="grid gap-3 sm:grid-cols-2">
        <KeySelect label="Second left key" headers={left.headers} index={c} onSelect={setC} />
        <KeySelect label="Second right key" headers={right.headers} index={d} onSelect={setD} />
      </div>}
      <label className="grid gap-1">Treat as null
        <select className={csvSelect} value={marker} onChange={e => setMarker(e.target.value)}>
          {markers.map(m => <option key={m} value={m}>{m || "No marker"}</option>)}
        </select>
      </label>
      <p className="text-sm">Match exact text, including spaces, case and leading zeros. Blank, whitespace-only or marked
        cells make the entire key incomplete and never match. Apply these rules when joining in your own tool.</p>
      {!plan && <p role="alert">Choose two different fields on each side.</p>}
    </section>
    {children(plan, [a, b, c, d, composite, marker].join(":"))}
  </>;
}
