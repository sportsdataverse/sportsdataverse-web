"use client";

import { useRef, useState, type ComponentType } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { parseCsv, ProfileIssue, readCsv } from "@lib/csvProfile";
import { panel } from "./PublicDataPage";

type Sheet = ReturnType<typeof parseCsv>;
const button = buttonVariants({ variant: "outline", className: "min-h-11" });

export default function CsvSource({ example, prompt, report: Report }: {
  example: string; prompt: string; report: ComponentType<{ sheet: Sheet }>;
}) {
  const latest = useRef(0);
  const [sheet, setSheet] = useState<{ id: number; data: Sheet } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function clear() {
    latest.current++;
    setSheet(null);
    setError("");
    setMessage("");
  }

  async function inspect(file?: File) {
    clear();
    const id = latest.current;
    setMessage("Reading CSV…");
    try {
      const text = file ? await readCsv(file) : example;
      if (latest.current !== id) return;
      setSheet({ id, data: parseCsv(text) });
      setMessage(file ? "Local file ready." : prompt);
    } catch (e) {
      if (latest.current !== id) return;
      setMessage("");
      setError(e instanceof ProfileIssue ? e.message : "Could not read this file. Choose another CSV.");
    }
  }

  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose data</h2>
      <p className="text-sm">Use a comma-separated UTF-8 file with a header, up to 2 MiB, 20,000 rows,
        100 columns and 200,000 data cells. No upload or account required.</p>
      <label className="grid gap-2 font-medium">Local CSV
        <input type="file" accept=".csv,text/csv" className="min-h-11 w-full min-w-0 rounded-md border p-2 text-sm"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void inspect(file);
          }}/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => inspect()}>Try practice scores</button>
        <button className={button} onClick={clear}>Clear data</button>
      </div>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
    </section>
    {sheet && <Report key={sheet.id} sheet={sheet.data}/>}
  </>;
}
