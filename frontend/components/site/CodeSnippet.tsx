"use client";

import { useRef, useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";

/** `wrap="off"` keeps each line of code whole and scrolls sideways instead. */
type Props = { code: string; label: string; format: string; rows?: number; wrap?: "off" };

export default function CodeSnippet({ code, label, format, rows = 8, wrap }: Props) {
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

  return <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
    <textarea ref={field} aria-label={label} readOnly value={code} rows={rows} wrap={wrap}
      className="w-full min-w-0 rounded-md border bg-muted p-3 font-mono text-xs" />
    <button type="button" className={buttonVariants({ variant: "outline", className: "min-h-11" })}
      onClick={copy}>Copy {format}</button>
    <span role="status">{status}</span>
  </div>;
}
