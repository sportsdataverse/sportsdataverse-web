import { useRef, useState, type ComponentType } from "react";
import { parseCsv, readCsv, ProfileIssue } from "@lib/csvProfile";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel } from "./PublicDataPage";

export type CsvSheet = ReturnType<typeof parseCsv>;
export type CsvSheets = { left: CsvSheet; right: CsvSheet; sources?: [Blob, Blob] };
type Slot = { message: string; sheet?: CsvSheet; source?: Blob; error?: boolean; id?: number };
type Pair = [Slot, Slot];

export const csvButton = buttonVariants({ variant: "outline", className: "min-h-11" });
export const csvSelect = control + " min-h-11 min-w-0 max-sm:text-base";

export function saveReport(contents: string, filename: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([contents], { type: type + ";charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function KeySelect({ label, headers, index, onSelect }: {
  label: string; headers: string[]; index: number; onSelect: (index: number) => void;
}) {
  return <label className="grid min-w-0 gap-1">{label}
    <select className={csvSelect} value={index} onChange={e => onSelect(Number(e.target.value))}>
      {headers.map((name, i) => <option key={i} value={i}>{name}</option>)}
    </select>
  </label>;
}

const empty: Pair = [{ message: "" }, { message: "" }];

export default function CsvPair({ labels, sample, Report }: {
  labels: [string, string]; sample: [string, string]; Report: ComponentType<CsvSheets>;
}) {
  const [slots, setSlots] = useState(empty);
  const tickets = useRef([0, 0]);
  const [left, right] = slots;

  function reset(practice: boolean) {
    const a = ++tickets.current[0];
    const b = ++tickets.current[1];
    setSlots(practice ? [
      { message: "Practice file", id: a, source: new Blob([sample[0]]), sheet: parseCsv(sample[0]) },
      { message: "Practice file", id: b, source: new Blob([sample[1]]), sheet: parseCsv(sample[1]) },
    ] : empty);
  }

  async function load(file: File, i: number) {
    const id = ++tickets.current[i];
    function update(slot: Slot) {
      setSlots(([a, b]) => i === 0 ? [slot, b] : [a, slot]);
    }
    update({ message: "Reading…" });
    try {
      const text = await readCsv(file);
      if (tickets.current[i] === id) update({ id, message: file.name, source: file, sheet: parseCsv(text) });
    } catch (e) {
      if (tickets.current[i] === id) update({
        error: true, message: e instanceof ProfileIssue ? e.message : "Could not read the file. Try a different CSV.",
      });
    }
  }

  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose two files</h2>
      <p className="text-sm">Use UTF-8 CSV files with a header. Each file can have up to 2 MiB, 20,000 rows, 100 columns and 200,000 cells.
        Files stay in this tab. No upload or sign-in required.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map(({ sheet, message, error }, i) => <div key={i} className="min-w-0 space-y-1">
          <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-md border px-3 text-sm font-semibold hover:bg-muted focus-within:outline-2">
            {labels[i]} <span aria-hidden="true" className="text-primary">{sheet ? "Replace" : "Choose"}</span>
            <input type="file" accept=".csv,text/csv" className="sr-only"
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void load(file, i);
              }} />
          </label>
          <p role={error ? "alert" : "status"} className="text-sm [overflow-wrap:anywhere]">
            {message}{sheet && " · Rows " + sheet.rows.length + " · Columns " + sheet.headers.length}
          </p>
        </div>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={csvButton} onClick={() => reset(true)}>Try practice files</button>
        <button className={csvButton} onClick={() => reset(false)}>Clear files</button>
      </div>
    </section>
    {left.sheet && right.sheet && <Report key={left.id + ":" + right.id} left={left.sheet} right={right.sheet} sources={left.source && right.source ? [left.source, right.source] : undefined} />}
  </>;
}
