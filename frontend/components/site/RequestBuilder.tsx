"use client";

import { useState } from "react";
import { requestBundle, templates } from "@lib/requestBuilder";
import CodeSnippet from "./CodeSnippet";

type Template = keyof typeof templates;
const control = "min-h-11 w-full rounded-md border bg-background px-3";
const action = "inline-flex min-h-11 items-center underline";

export default function RequestBuilder() {
  const [template, setTemplate] = useState<Template>("scores");
  const [limit, setLimit] = useState("3");
  const [offset, setOffset] = useState("0");
  const [language, setLanguage] = useState("curl");
  const bundle = requestBundle(limit, offset);

  function reset(key: Template) {
    setTemplate(key);
    setLimit(templates[key].limit);
    setOffset(templates[key].offset);
  }

  return <section id="builder" aria-labelledby="builder-title" className="min-w-0 scroll-mt-24 space-y-3 border-y py-5">
    <h3 id="builder-title" className="font-bold">Build a schedule request</h3>
    <p>Adjust the 2025 example locally. Only the first three games are in the sample below.
      No key is needed here. Running a snippet uses your API allowance.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Starting request<select value={template} className={control} onChange={e => reset(e.target.value as Template)}>
        {Object.entries(templates).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
      </select></label>
      <label>Games per page<input inputMode="numeric" autoComplete="off" className={control} value={limit} maxLength={6}
        onChange={e => setLimit(e.target.value)}/></label>
      <label>Games to skip<input inputMode="numeric" autoComplete="off" className={control} value={offset} maxLength={6}
        onChange={e => setOffset(e.target.value)}/></label>
    </div>
    <button type="button" className={action} onClick={() => reset(template)}>Reset parameters</button>
    {!bundle ? <p role="alert">Use whole numbers from 1 to 100 per page and 0 to 99,999 to skip, without leading zeros.</p> : <>
      <p className="break-all font-mono text-sm">{bundle.method} {bundle.url}</p>
      <label className="block">Snippet language<select className={control} value={language} onChange={e => setLanguage(e.target.value)}>
        {Object.keys(bundle.snippets).map(name => <option key={name}>{name}</option>)}
      </select></label>
      <CodeSnippet key={bundle.url + language} format={language + " request"} code={bundle.snippets[language]} label="Generated request"/>
      <div className="flex flex-wrap gap-x-5">
        <a className={action} download="schedule-requests.json" href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(bundle, null, 2))}>
          Download all four examples</a>
        <a className={action} href={bundle.contract}>Check the schedule contract</a>
      </div>
    </>}
  </section>;
}
