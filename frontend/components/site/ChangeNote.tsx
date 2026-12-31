"use client";

import { useEffect, useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control } from "./PublicDataPage";

const reasons = ["Waiting for the next release", "Investigating coverage", "Checking repeated names", "Checking the source"];
const button = buttonVariants({ variant: "outline", className: "min-h-11" });

export default function ChangeNote({ file, revision }: { file: string; revision: string }) {
  const [reason, choose] = useState(reasons[0]);
  const [message, say] = useState("");
  const key = "sdv:change-note:" + file;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const note = JSON.parse(raw);
        if (!note || !reasons.includes(note.reason)) return;
        if (note.revision !== revision) {
          say("Release changed. Review reopened.");
          return;
        }
        choose(note.reason);
        say("Deferred on this device. " + note.reason + ".");
      } catch {
        say("No readable note on this device.");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [key, revision]);

  function save(defer: boolean) {
    try {
      if (defer) localStorage.setItem(key, JSON.stringify({ reason, revision }));
      else localStorage.removeItem(key);
      say(defer ? "Deferred on this device. " + reason + "." : "Review reopened.");
    } catch {
      say("Cannot change notes in this browser.");
    }
  }

  return <div className="space-y-2 border-t pt-3">
    <label className="grid gap-1">Reason to defer this review on this device
      <select className={control + " min-h-11 max-sm:text-base"} value={reason} onChange={e => choose(e.target.value)}>
        {reasons.map(r => <option key={r}>{r}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-2">
      <button className={button} onClick={() => save(true)}>Defer review</button>
      <button className={button} onClick={() => save(false)}>Reopen review</button>
    </div>
    <p role="status">{message}</p>
  </div>;
}
