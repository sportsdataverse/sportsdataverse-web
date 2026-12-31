"use client";

import { useEffect, useState } from "react";
import { type findTools, kitNotes } from "@lib/toolDirectory";
import { textLink } from "./PublicDataPage";

// Build a checklist of all matching tools, including rows outside the visible window.
export default function ToolExport({ tools }: { tools: ReturnType<typeof findTools> }) {
  const [active, prepare] = useState(false);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => {
      const notes = kitNotes(tools.map(t => t.id));
      setUrl("data:text/markdown;charset=utf-8," + encodeURIComponent(notes));
    });
    return () => cancelAnimationFrame(frame);
  }, [active, tools]);

  return <div className="flex min-h-11 flex-wrap items-center gap-x-4 text-sm">
    {!active ? <button className={textLink + " min-h-11"} onClick={() => prepare(true)}>
      Prepare matching tools (Markdown)
    </button> : <>
      {url && <a className={textLink + " inline-flex min-h-11 items-center"} href={url}
        download="sdv-matching-tools.md">Download {tools.length} matching {tools.length === 1 ? "tool" : "tools"}</a>}
      <button className={textLink + " min-h-11"} onClick={() => { prepare(false); setUrl(""); }}>
        Cancel export
      </button>
    </>}
    <span role="status" className="sr-only">{active && (url ? "Ready to download." : "Preparing the tool list.")}</span>
  </div>;
}
