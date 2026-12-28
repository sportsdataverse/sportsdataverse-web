"use client";
import { useState } from "react";
import type { Diagnostic } from "@lib/requestInspector";
import { Button } from "@components/ui/button";
export default function RequestInspector({
  history,
}: {
  history: Diagnostic[];
}) {
  const [message, set] = useState("");
  return (
    <details className="rounded border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Request inspector · {history.length}
      </summary>
      <p className="my-2">
        Last ten requests for this query. Preview shows field types for up to
        three rows. Quota and retry seconds appear when provided.
      </p>
      {history.map((item, i) => (
        <details key={i} className="border-t py-2">
          <summary className="cursor-pointer">
            {item.method} · {item.status} · {item.durationMs} ms ·{" "}
            {item.rowCount} rows
          </summary>
          <pre className="max-w-full whitespace-pre-wrap break-words">
            {JSON.stringify(item, null, 2)}
          </pre>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(JSON.stringify(item));
                set("Redacted diagnostics copied.");
              } catch {
                set("Copy unavailable. Select the diagnostics above.");
              }
            }}
          >
            Copy diagnostics
          </Button>
        </details>
      ))}
      <p role="status">{message}</p>
    </details>
  );
}
