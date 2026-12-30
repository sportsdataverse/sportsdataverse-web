"use client";

import { useRef, useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";

export default function EmbedSnippet({ format, code }: { format: "HTML" | "Markdown"; code: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus(format + " copied.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus("Select and copy the code manually.");
    }
  }

  return <div className="min-w-0 space-y-2">
    <label className="grid min-w-0 gap-2">Embed {format}
      <textarea ref={field} readOnly value={code} rows={format === "HTML" ? 9 : 7}
        className="w-full min-w-0 rounded-md border bg-muted p-3 font-mono text-xs" />
    </label>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={buttonVariants({ variant: "outline", className: "min-h-11" })}
        onClick={copy}>Copy {format}</button>
      <span role="status">{status}</span>
    </div>
  </div>;
}
