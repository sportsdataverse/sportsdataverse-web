"use client";

import { useState } from "react";
import { issueText, type IssueDraft } from "@lib/issueDraft";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

type Props = {
  file: { year: number; url: string; sha256: string };
  fields: string[];
  defaults: string[];
  filters: string[];
  source: Exclude<IssueDraft["source"], "local">;
};

const input = control + " min-h-11 min-w-0 w-full max-sm:text-base";

export default function IssueCapture({ file, fields, source, defaults, filters }: Props) {
  const [local, setLocal] = useState(false);
  const [draft, setDraft] = useState("");
  const [warning, setWarning] = useState("");
  function clear() {
    setDraft("");
    setWarning("");
  }
  return <section className={panel}>
    <h2 className="text-xl font-bold">Describe the discrepancy</h2>
    <p>Use public values only. Omit keys, private paths, contact details and logs. Review the exact text before you save.</p>
    <form method="dialog" className="space-y-4" onChange={clear} onSubmit={e => {
      e.preventDefault();
      clear();
      try {
        setDraft(issueText(file, local ? "local" : source, new FormData(e.currentTarget)));
      } catch (error) {
        setWarning(error instanceof Error ? error.message : "Check the report fields.");
      }
    }}>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={local} onChange={e => setLocal(e.target.checked)} />
        Private file mode
      </label>
      <label className="block">Issue type
        <select name="kind" className={input}>
          <option value="value">Value</option>
          <option value="coverage">Coverage</option>
          <option value="ordering">Ordering</option>
        </select>
      </label>
      {local ? <p>Only the season and issue type are included. Results are replaced with [private].
        No filename, filters, columns, hash or URL are saved.</p> : <>
        <fieldset>
          <legend>Affected fields · select at least one</legend>
          <div className="flex flex-wrap gap-x-4">
            {fields.map(field => <label key={field} className="flex min-h-11 items-center gap-2">
              <input type="checkbox" name="field" value={field} defaultChecked={defaults.includes(field)} />
              {field}
            </label>)}
          </div>
        </fieldset>
        <label className="block">Observed result
          <input className={input} name="observed" maxLength={500} required autoComplete="off" />
        </label>
        <label className="block">Expected result or explanation
          <input className={input} name="expected" maxLength={500} required autoComplete="off" />
        </label>
        <label className="block">Filters in order · one field=value per line, up to ten
          <textarea name="filters" rows={3} maxLength={5000} className={input}
            defaultValue={filters.join("\n")} placeholder="season=2025" />
        </label>
      </>}
      <button className={buttonVariants({ className: "min-h-11" })}>Preview issue</button>
    </form>
    {warning && <p role="alert">{warning}</p>}
    {draft && <div className="space-y-3">
      <h3 role="status" className="font-semibold">Report preview</h3>
      <pre className="whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-sm">{draft}</pre>
      <a className={textLink + " inline-flex min-h-11 items-center"} download="issue.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(draft)}>Save issue JSON</a>
    </div>}
  </section>;
}
