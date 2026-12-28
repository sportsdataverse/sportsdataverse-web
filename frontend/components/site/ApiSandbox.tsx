"use client";
import { useState } from "react";
import { simulateRead } from "@lib/apiSandbox";
import { Button } from "@components/ui/button";

const initial = { season: 2025, limit: 3, offset: 0 };
export default function ApiSandbox() {
  const [q, change] = useState(initial);
  const [reply, show] = useState(() => simulateRead(initial));
  function run(request = initial, limited = false) {
    change(request);
    show(simulateRead(request, limited));
  }
  return (
    <section
      className="min-w-0 space-y-3 rounded-lg border p-4"
      aria-label="Synthetic API sandbox"
    >
      <h2 className="text-xl font-semibold">API sandbox · Synthetic data</h2>
      <p>
        Practice GET /v1/mbb/schedule in this browser. The fictional 2025 season
        has six games. Choose 2024 for an empty result. No API key, network
        requests or quota use.
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(q);
        }}
      >
        {(["season", "limit", "offset"] as const).map((k) => (
          <label className="grid gap-1 capitalize" key={k}>
            {k}
            <input
              type="number"
              className="w-28 rounded border bg-background p-2"
              required
              value={q[k]}
              onChange={(e) => change({ ...q, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
        <Button type="submit">Simulate</Button>
      </form>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          disabled={!("next" in reply) || reply.next == null}
          onClick={() => {
            if ("next" in reply && reply.next != null)
              run({ ...q, offset: reply.next });
          }}
        >
          Next page
        </Button>
        <Button variant="outline" onClick={() => run(q, true)}>
          Simulate 429
        </Button>
        <Button variant="outline" onClick={() => run()}>
          Reset
        </Button>
      </div>
      <pre
        aria-live="polite"
        className="max-h-96 max-w-full overflow-auto rounded bg-muted p-3 text-sm"
      >
        {JSON.stringify(reply, null, 2)}
      </pre>
    </section>
  );
}
