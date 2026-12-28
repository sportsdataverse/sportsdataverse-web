"use client";
import { supportCase } from "@lib/clientKit";
import { useState } from "react";
import type { Diagnostic } from "@lib/requestInspector";
import { Button } from "@components/ui/button";
export default function RequestInspector({
  history,
}: {
  history: Diagnostic[];
}) {
  const [message, set] = useState("");
  const [file, preview] = useState("");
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
          <Button
            className="min-h-11"
            variant="outline"
            onClick={() => preview(supportCase(item, crypto.randomUUID()))}
          >
            Preview support file
          </Button>
        </details>
      ))}
      {file && (
        <section className="my-3 space-y-3">
          <h3 className="font-semibold">Local support case</h3>
          <p>
            Check the request shape and simulated response before sharing. The
            case reference is generated locally. No ticket is sent.
          </p>
          <pre
            className="max-h-64 overflow-auto whitespace-pre-wrap break-words"
            tabIndex={0}
          >
            {file}
          </pre>
          <a
            className="inline-flex min-h-11 items-center underline"
            href={
              "data:application/json;charset=utf-8," + encodeURIComponent(file)
            }
            download="sdv-support.json"
          >
            Download support file
          </a>
          <Button
            className="min-h-11"
            variant="outline"
            onClick={() => preview("")}
          >
            Clear preview
          </Button>
        </section>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
