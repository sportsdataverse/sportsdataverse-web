"use client";
import { useState } from "react";
import { impacts, observed, type Revision } from "@lib/correctionInbox";
import type { Saved } from "@lib/projects";
import type { Row } from "@lib/workspaceQuery";
import { changeProjects } from "./SavedProjects";
import { Button } from "@components/ui/button";

export default function CorrectionInbox({ changes }: { changes: Revision[] }) {
  const [list, set] = useState<ReturnType<typeof impacts>>([]);
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  const [result, show] = useState<{ id: string; rows: Row[] }>();
  async function check(item?: Saved) {
    wait(true);
    show(undefined);
    say("");
    try {
      const next = impacts(
        (await changeProjects({ action: "list" })).items,
        changes,
      );
      set(next);
      if (!item) {
        say(next.length + " matching saved queries.");
        return;
      }
      const current = next.find((v) => v.item.id === item.id)?.item;
      if (
        !current ||
        JSON.stringify(current.query) !== JSON.stringify(item.query)
      )
        throw Error();
      const res = await fetch("/api/account/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "query", ...current.query }),
        cache: "no-store",
      });
      if (!res.ok) throw Error();
      const page = await res.json();
      if (!Array.isArray(page.data)) throw Error();
      show({ id: item.id, rows: page.data });
      say("Current page retrieved. Check the values below.");
    } catch {
      set([]);
      say(
        "Cannot verify the saved query or load its data. Check your access and try again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border p-5">
      <h2 className="text-xl font-semibold">Correction inbox</h2>
      <p>
        Find saved NBA player box scores filtered by exact game or athlete ID. A
        corrected row may fall outside the first page. A rerun checks the
        current page without changing your saved query.
      </p>
      <Button disabled={busy} className="min-h-11" onClick={() => check()}>
        Check saved queries
      </Button>
      <p role="status">{busy ? "Checking…" : message}</p>
      {list.map(({ item, relevant }) => (
        <article className="space-y-2 border-t py-4" key={item.id}>
          <h3 className="break-words font-semibold">
            {item.project} / {item.name}
          </h3>
          {relevant.map((v, i) => (
            <div key={i}>
              <p>
                {v.label} · corrected {v.end}
              </p>
              {v.rows
                .filter((row) => row.status === "Corrected")
                .map((r) => (
                  <p key={r.field}>
                    {r.field} changed from {r.before} to {r.after}.
                    {result?.id === item.id &&
                      " Current result · " + observed(v, r.field, result.rows)}
                  </p>
                ))}
            </div>
          ))}
          <Button
            className="min-h-11"
            variant="outline"
            disabled={busy}
            onClick={() => check(item)}
          >
            Rerun · 1 query
          </Button>
        </article>
      ))}
    </section>
  );
}
