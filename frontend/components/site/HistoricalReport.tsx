"use client";

import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { readSettings, settingsFile } from "@lib/history/settings";
import { useId, useState, type CSSProperties } from "react";
import FantasyRoster from "./FantasyRoster";
import BroadcastCard from "./BroadcastCard";
import HistoryPlot from "./HistoryPlot";
import { Button } from "@components/ui/button";
import DataTable from "@components/DataTable";
import { resultTable } from "@lib/resultTable";
import type { Panel } from "@lib/history/read";
import type { Definition } from "@lib/history/catalog";

function Results({ panel }: { panel: Panel }) {
  const [start, page] = useState(0);
  const [source, inspect] = useState<number | null>(null);
  const recordId = useId();
  const model = resultTable(panel.rows.slice(start, start + 25));
  return <section className="min-w-0 space-y-3">
    <h2 className="text-xl font-semibold">{panel.title}</h2>
    {panel.note && <p className="text-sm text-muted-foreground">{panel.note}</p>}
    {panel.csv && <a className="text-sm underline" download="supporting-evidence.csv"
      href={"data:text/csv;charset=utf-8," + encodeURIComponent(panel.csv)}>Download all evidence as CSV</a>}
    {panel.scenario && <a className="text-sm underline" download="conference-scenario.json"
      href={"data:application/json;charset=utf-8," + encodeURIComponent(panel.scenario)}>Save scenario as JSON</a>}
    {!!panel.court?.length && <figure className="space-y-2">
      <svg viewBox="-1 -1 96 52" role="img" aria-label="Points per attempt compared with the model by square"
        className="w-full max-w-3xl rounded-lg border bg-card">
        <g stroke="currentColor" strokeWidth="0.15" fill="none" opacity="0.55">
          <path d="M0 0H94V50H0ZM47 0V50M0 17H19V33H0M94 17H75V33H94" />
          <circle cx="47" cy="25" r="6" /><circle cx="5.25" cy="25" r="0.75" />
        </g>
        {panel.court.map(b => <path key={b.X + "-" + b.Y} d={squarePath(1.85)}
          transform={"translate(" + b.X + " " + b.Y + ")"}
          fill={b.Difference > 0 ? "#087f8c" : b.Difference < 0 ? "#d75f16" : "#8493a6"}>
          <title>{b.X}, {b.Y} ft · {b.Attempts} attempts · Difference from expected {b.Difference}</title>
        </path>)}
      </svg>
      <figcaption className="text-sm">Teal above expectation · Orange below · Gray equal. X and Y measure the square center from the top left, in feet.</figcaption>
    </figure>}
    {panel.plot && <HistoryPlot plot={panel.plot} />}
    {model ? <DataTable label={panel.title} {...model} /> : <p>No matching records.</p>}
    {!!panel.gameRecords?.length && <>
      <nav aria-label="Original game records" className="flex flex-wrap gap-3 text-sm">
        <span>Game records</span>
        {panel.gameRecords.slice(start, start + 25).map((game, i) =>
          <a key={game.id} className="break-all underline" href={"#" + recordId}
            onClick={() => inspect(start + i)}>{game.id}</a>)}
      </nav>
      <div id={recordId} tabIndex={-1} aria-live="polite">
        {source !== null && source >= start && source < start + 25 &&
          <pre className="overflow-x-auto rounded-md border p-3 text-sm">{panel.gameRecords[source]?.source}</pre>}
      </div>
    </>}
    {panel.sequences?.slice(start, start + 25).map(({ label, plays }, i) =>
      <details key={start + i} className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">{label}</summary>
        <ol className="ml-6 mt-3 list-decimal space-y-1 break-words">
          {plays.map((play, n) => <li key={n}>{play}</li>)}
        </ol>
      </details>)}
    {panel.rows.length > 25 && <div className="flex items-center gap-3 text-sm">
      <Button variant="outline" disabled={!start} onClick={() => page(start - 25)}>Previous</Button>
      {start + 1}–{Math.min(start + 25, panel.rows.length)} of {panel.rows.length}
      <Button variant="outline" disabled={start + 25 >= panel.rows.length} onClick={() => page(start + 25)}>Next</Button>
    </div>}
    {panel.curl && <pre className="overflow-x-auto rounded-md border p-3 text-sm">{panel.curl}</pre>}
  </section>;
}

const style = "min-w-0 rounded-md border bg-background p-2 text-sm";
export default function HistoricalReport({ name, definition }: { name: string; definition: Definition }) {
  const [notes, edit] = useState<Record<string, string>>({});
  const [accent, brand] = useState("#0c8992");
  const [revision, restart] = useState(0);
  const [settings, remember] = useState("");
  const [permalink, save] = useState("");
  const [pending, wait] = useState(false);
  const [data, set] = useState<Panel[]>([]);
  const [message, report] = useState("");
  function reset() { remember(""); set([]); report(""); save(""); }
  async function load(params: Record<string, FormDataEntryValue>) {
    reset(); wait(true);
    try {
      const response = await fetch("/api/account/history", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, params }),
      });
      const payload = await response.json();
      if (!response.ok) return report(payload.message || "Report unavailable.");
      if (name === "ratings") save("/workspace/history/ratings?" + new URLSearchParams(params as Record<string, string>));
      if (definition.settings) remember(settingsFile(name, definition, params));
      set(payload.panels);
    } catch { report("Unable to load this report."); }
    finally { wait(false); }
  }
  return <div className="space-y-6">
    {definition.lab && <p className="text-sm text-muted-foreground">Start with the fictional example or replace it with your own historical records in the same format. Records are sent to SDV for this calculation. Use only data you can share.</p>}
    <form onReset={() => { reset(); restart(n => n + 1); }} onChange={reset} onSubmit={e => {
      e.preventDefault();
      void load(Object.fromEntries(new FormData(e.currentTarget)));
    }}>
      <fieldset disabled={pending} className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-5">
        <legend className="px-2 text-sm">{definition.developer ? "Developer" : "Hobby"} and above · {definition.lab || name === "simulation" ? "Uses supplied records" : "Dataset reads count toward usage"}</legend>
        {definition.settings && <details className="w-full min-w-0 rounded-md border p-3 text-sm">
          <summary className="cursor-pointer">Reopen private settings</summary>
          <p className="mt-2">Paste the downloaded JSON. Records are excluded, so supply the matching dataset before running.</p>
          <textarea aria-label="Saved settings" maxLength={16000} rows={3} className={style + " my-2 w-full font-mono"} />
          <Button type="button" variant="outline" onClick={e => {
            const form = e.currentTarget.form;
            const source = e.currentTarget.closest("details")?.querySelector("textarea");
            const values = readSettings(name, definition, source?.value ?? "");
            if (!form || !values) return report("Use the settings file saved by this tool.");
            for (const [field, value] of Object.entries(values)) {
              const control = form.elements.namedItem(field);
              if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement ||
                control instanceof HTMLTextAreaElement) control.value = value;
            }
            reset();
            report("Settings restored. Check your records and run the report.");
          }}>Restore settings</Button>
        </details>}
        {Object.entries(definition.fields).map(([key, f]) => name === "fantasy" && key === "dataset"
          ? <FantasyRoster key={revision} initial={f.initial!} onEdit={reset} /> : <label className={"grid min-w-0 gap-1 text-sm " + (f.type === "textarea" ? "w-full" : "grow")} key={key}>
          {f.label}
          {f.options ? <select className={style} name={key} defaultValue={f.initial}>
            {f.options.map(o => <option key={o}>{o}</option>)}
          </select> : f.type === "textarea"
            ? <textarea className={style + " font-mono"} rows={8} name={key} defaultValue={f.initial} required />
            : <input className={style} name={key} defaultValue={f.initial} type={f.type ?? "text"} required />}
        </label>)}
        {name === "resume" && <Button type="button" variant="outline" onClick={e => {
          const edits = e.currentTarget.form?.elements.namedItem("changes");
          if (edits instanceof HTMLTextAreaElement) { edits.value = "[]"; reset(); }
        }}>Clear changes</Button>}
        {definition.lab && <Button type="reset" variant="outline">Reset example</Button>}
        <Button type="submit">{pending ? "Loading…" : "Run report"}</Button>
      </fieldset>
    </form>
    {settings && <a className="underline" download={name + "-settings.json"}
      href={"data:application/json;charset=utf-8," + encodeURIComponent(settings)}>Save settings without records</a>}
    {permalink && <a href={permalink} className="underline">Bookmark these comparison settings</a>}
    <p role="status">{message}</p>
    {name === "gameNotes" && data[0] && <BroadcastCard panel={data[0]} />}
    {name === "mediaGuide" && data.length > 0 ? <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <label>Guide accent <input type="color" value={accent} onChange={e => brand(e.target.value)} /></label>
        <Button variant="outline" onClick={() => edit({})}>Clear editorial notes</Button>
        <span className="text-sm">Notes stay on this page when you rerun a team section. Closing this page clears them.</span>
      </div>
      {data.map((panel, i) => {
        const id = panel.title.split(" · through ")[0];
        return <article key={panel.title} style={{ "--chart-1": accent, borderColor: accent } as CSSProperties} className="min-w-0 space-y-3 border-l-4 pl-4">
          <Results panel={panel}/>
          {i < 5 && <label className="grid gap-2 text-sm">Editorial notes · {panel.title}
            <textarea className={style} maxLength={4000} rows={3} value={notes[id] ?? ""}
              onChange={e => edit({ ...notes, [id]: e.target.value })} />
          </label>}
        </article>;
      })}
    </> : data.map((panel, index) => <Results key={index} panel={panel} />)}
  </div>;
}
