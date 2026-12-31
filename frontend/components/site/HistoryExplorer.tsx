"use client";

import { useState } from "react";
import { historyRoots, historySnapshot, previewHistory, sampleVariables } from "@lib/historyExplorer";
import CodeSnippet from "./CodeSnippet";
import QueryLimits from "./QueryLimits";

const field = "w-full min-w-0 rounded-md border bg-background p-3 font-mono max-sm:text-base";
const button = "min-h-11 text-left underline underline-offset-4";

export default function HistoryExplorer() {
  const [root, setRoot] = useState<string>(historyRoots[0]);
  const [text, setText] = useState(sampleVariables);
  const [refusal, setRefusal] = useState("");
  const result = previewHistory(root, text);

  function checkLive() {
    const live = previewHistory("liveGame", text);
    setRefusal("issue" in live ? live.issue : "");
  }

  return <section aria-labelledby="history-example" className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere] sm:p-6">
    <h2 id="history-example" className="text-xl font-bold">Explore historical GraphQL</h2>
    <p>Scale preview · NFL schema snapshot <code>{historySnapshot}</code>. Practice with invented rows in this browser.
      The example cannot run a request, use an API key or change your plan.</p>
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <label className="grid gap-1">Historical root
          <select className={field} value={root} onChange={e => setRoot(e.target.value)}>
            {historyRoots.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <p>Both roots require historical GraphQL access. Live snapshots and subscriptions require Live or Enterprise with live access enabled.</p>
        <button type="button" className={button} onClick={checkLive}>Check liveGame permission</button>
        <p role="status">{refusal}</p>
      </div>
      <div className="min-w-0">
        <label className="grid gap-1">Preview variables · JSON
          <textarea value={text} rows={5} className={field} maxLength={512} spellCheck={false}
            aria-invalid={"issue" in result} aria-describedby="season-help"
            onChange={e => setText(e.target.value)} />
        </label>
        <p id="season-help" className="mt-2">Use one season from 1920 through 2025, first from 1 to 100 and a true or false count.</p>
        <button type="button" className={button} onClick={() => setText(sampleVariables)}>Reset preview variables</button>
      </div>
    </div>
    {"issue" in result ? <p role="alert">{result.issue}</p> : <>
      <div className="space-y-2">
        <h3 className="font-bold">Named fragment</h3>
        <p><code>SeasonFields</code> selects {result.fields.join(", ")} on each node. Reuse it on the same object type.</p>
        <pre className="whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{result.query}</pre>
        <details>
          <summary className="cursor-pointer py-3 font-medium">Copy a query with variables</summary>
          <p className="mb-2">Request body for a GraphQL client. The separate workspace runner accepts only its own templates.</p>
          <CodeSnippet key={result.request} label="Historical request body" format="request body" code={result.request} />
        </details>
        <details>
          <summary className="cursor-pointer py-3 font-medium">Inspect the sample response</summary>
          <p>The connection contains one list level, <code>nodes</code>. Each item is an object. The first row includes
            <code> games</code> with a null value because that field failed.{" "}
            {result.values.count ? "The response includes totalCount." : "The totalCount field is absent because count is false."}</p>
          <pre className="mt-2 whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{JSON.stringify(result.response, null, 2)}</pre>
        </details>
      </div>
      <QueryLimits root={result.root} {...result.values} />
    </>}
  </section>;
}
