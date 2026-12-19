"use client";

import { useState, type FormEvent } from "react";
import type { ReactNode } from "react";

type Phase = "idle" | "sending" | "done" | "error";

/**
 * Newsletter signup → POST /api/join. Native email validation; the server
 * stores the person first and syncs Resend second (lib/join.ts).
 */
export default function NewsletterForm({ placement, children }: {
  placement: "footer" | "about";
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = new FormData(form).get("email");
    setPhase("sending");
    setMessage("");
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, wants: { newsletter: true }, placement }),
      });
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      setPhase(res.ok ? "done" : "error");
      setMessage(body.message ?? (res.ok ? "You're on the list." : "Something went wrong."));
      if (res.ok) form.reset();
    } catch {
      setPhase("error");
      setMessage("Network error. Try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6" aria-label="Newsletter sign-up">
      <fieldset disabled={phase === "sending"} className="group min-w-0" aria-busy={phase === "sending"}>
        {children}
      </fieldset>
      <p
        role="status"
        aria-live="polite"
        className={`mt-2 min-h-4 text-xs ${phase === "error" ? "text-destructive" : "text-muted-foreground"}`}
      >
        {message}
      </p>
    </form>
  );
}
