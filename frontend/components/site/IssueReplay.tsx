"use client";

import { useRef, useState } from "react";
import { parseIssue, type IssueDraft } from "@lib/issueDraft";
import { parseCsv, readCsv, ProfileIssue } from "@lib/csvProfile";
import { annotations, evaluateReplay, resolution, selectRows, type Expectation } from "@lib/issueReplay";
import { csvButton, csvSelect, saveReport } from "./CsvPair";

function ReplayCheck({ data, issue }: { data: ReturnType<typeof selectRows>; issue: IssueDraft }) {
  const [note, annotate] = useState(annotations[0]);
  const [result, setResult] = useState<ReturnType<typeof evaluateReplay> | null>(null);
  const preferred = data.headers.find(h => issue.fields.includes(h));
  function run(form: FormData) {
    const read = (key: string) => String(form.get(key) ?? "");
    const field = read("field");
    let rule: Expectation;
    switch (issue.kind) {
      case "coverage":
        rule = { kind: issue.kind, min: read("min"), max: read("max") };
        break;
      case "value":
        rule = { kind: issue.kind, field, row: read("row"), expected: read("expected"),
          tolerance: read("tolerance"), unit: read("unit") };
        break;
      case "ordering":
        rule = { kind: issue.kind, field, order: read("order") };
        break;
    }
    setResult(evaluateReplay(data, rule));
  }

  return <div className="space-y-3">
    {data.changed && <p role="alert">The selected file differs from the recorded checksum. Results are inconclusive.</p>}
    {!!data.unsupported.length && <p role="alert" className="break-all">
      Unsupported filters · {data.unsupported.join(", ")}. Only supported filters apply. Results are inconclusive.
    </p>}
    <p>{data.rows.length} rows after exact filters. Enter a check matching the report’s expectation.</p>
    <form className="grid gap-3 sm:grid-cols-2" onChange={() => setResult(null)}
      onSubmit={e => { e.preventDefault(); run(new FormData(e.currentTarget)); }}>
      {issue.kind === "coverage" ? <>
        <label>Minimum rows<input name="min" className={csvSelect} required inputMode="numeric"/></label>
        <label>Maximum rows<input name="max" className={csvSelect} required inputMode="numeric"/></label>
      </> : <>
        <label>Comparison field<select name="field" className={csvSelect} defaultValue={preferred}>
          {data.headers.map(h => <option key={h}>{h}</option>)}
        </select></label>
        {issue.kind === "value" ? <>
          <label>Filtered row number<input name="row" className={csvSelect} required defaultValue="1" inputMode="numeric"/></label>
          <label>Expected number<input name="expected" className={csvSelect} required inputMode="decimal"/></label>
          <label>Absolute tolerance<input name="tolerance" className={csvSelect} required inputMode="decimal"/></label>
          <label>Unit for both values<input name="unit" className={csvSelect} maxLength={40} required/></label>
        </> : <label>Expected order, one value per line
          <textarea name="order" rows={4} required maxLength={2097152} className={csvSelect}/>
        </label>}
      </>}
      <button className={csvButton + " self-end"} type="submit">Run comparison</button>
    </form>
    {result && <>
      <p role="status">{result.outcome} · {result.detail}</p>
      <label className="block">Local review note
        <select className={csvSelect} value={note} onChange={e => annotate(e.target.value)}>
          {annotations.map(label => <option key={label}>{label}</option>)}
        </select>
      </label>
      <button className={csvButton} onClick={() => saveReport(resolution(result, note), "resolution.json", "application/json")}>
        Save findings only (JSON)
      </button>
    </>}
  </div>;
}

export default function IssueReplay() {
  const [draft, setDraft] = useState<IssueDraft | null>(null);
  const [data, setData] = useState<ReturnType<typeof selectRows> | null>(null);
  const [message, say] = useState("");
  const sequence = useRef(0);
  function clear() {
    sequence.current++;
    setData(null);
    say("");
  }
  async function load(file: File, issue?: IssueDraft) {
    clear();
    const id = sequence.current;
    if (!issue) setDraft(null);
    say("Reading on this device…");
    try {
      if (issue) {
        const sheet = parseCsv(await readCsv(file));
        const digest = issue.sha256 ? await crypto.subtle.digest("SHA-256", await file.arrayBuffer()) : null;
        const hash = digest ? Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("") : "";
        if (sequence.current === id) setData(selectRows(issue, sheet, hash));
      } else {
        if (file.size > 65536) throw Error("Report too large");
        const parsed = parseIssue(await file.text());
        if (sequence.current === id) setDraft(parsed);
      }
      if (sequence.current === id) say("");
    } catch (error) {
      if (sequence.current === id) say(error instanceof ProfileIssue ? error.message :
        issue ? "Unable to read this CSV." : "Choose a supported version 1 report up to 64 KiB.");
    }
  }
  const picker = (label: string, accept: string, issue?: IssueDraft) => <label className="grid gap-1">{label}
    <input className="min-h-11 min-w-0 max-w-full rounded-md border p-2 text-sm" type="file"
      accept={accept} onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void load(file, issue);
      }}/>
  </label>;
  return <div className="space-y-3">
    <p>Choose a report and its corresponding CSV on this device. No files are uploaded.</p>
    {picker("Issue report (JSON)", ".json,application/json")}
    {draft && <div className="space-y-2 [overflow-wrap:anywhere]">
      <p>{draft.kind} · {draft.source} · {draft.season}</p>
      {draft.fields.length > 0 && <p>Reported fields · {draft.fields.join(", ")}</p>}
      {draft.filters.length > 0 && <p>Filters in order · {draft.filters.join(" · ")}</p>}
      <p>Reported · {draft.observed}</p>
      <p>Expected · {draft.expected}</p>
      <p>{draft.source === "local" ? "Local reports omit filters. Use an equivalent, already filtered file."
        : "The original checksum, season and exact filters apply. Use the complete release file."}</p>
      {picker("Equivalent CSV up to 2 MiB", ".csv,text/csv", draft)}
    </div>}
    <p role="status">{message}</p>
    {data && draft && <ReplayCheck issue={draft} data={data}/>}
    <button className={csvButton} onClick={() => { clear(); setDraft(null); }}>Clear replay</button>
  </div>;
}
