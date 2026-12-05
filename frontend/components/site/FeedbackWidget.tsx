"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { MessageSquare } from "lucide-react";
import { Button } from "@components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog";
import { FEEDBACK_CATEGORIES, MAX_MESSAGE, type FeedbackCategory } from "@lib/feedback";

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

const AUTH_PAGES = ["/signin", "/signup", "/verify-email", "/reset-password"];

/** The "Feedback" button on every site page: a form for a signed-in owner, a sign-in prompt otherwise. */
export default function FeedbackWidget() {
  const { data: session, status } = useSession();
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  // a reply that lands while the dialog is closed isn't shown on the next open
  const openRef = useRef(false);
  const errorId = useId();

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const r = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, message, page: pathname }),
    }).catch(() => null);
    const out = (await r?.json().catch(() => null)) as { message?: string } | null;
    setBusy(false);
    const ok = r?.status === 201;
    // cleared even when the dialog closed meanwhile, so a reopen can't send it twice
    if (ok) setMessage("");
    if (!openRef.current) return;
    setResult({ ok, text: out?.message ?? "Feedback can't be sent right now. Try again later." });
  }

  // the sign-in pages are the prompt's own target: no button there
  if (AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        openRef.current = o;
        if (!o) setResult(null);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="fixed right-4 bottom-14 z-40 shadow-lg md:bottom-4 print:hidden">
          <MessageSquare aria-hidden className="size-4" />
          Feedback
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send feedback</DialogTitle>
          <DialogDescription>A bug, a data problem or an idea: it goes straight to the SportsDataverse team.</DialogDescription>
        </DialogHeader>
        {status === "loading" ? null : !session?.owner ? (
          <div className="space-y-4">
            <p className="text-sm">Sign in so we know which account it&apos;s about and can reply.</p>
            <Button asChild>
              <Link href={`/signin?callbackUrl=${encodeURIComponent(pathname)}`}>Sign in to send feedback</Link>
            </Button>
          </div>
        ) : result?.ok ? (
          <p role="status" className="text-sm">
            {result.text}
          </p>
        ) : (
          <form onSubmit={send} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">About</span>
              <select className={FIELD} value={category} onChange={(e) => setCategory(e.target.value as FeedbackCategory)}>
                {FEEDBACK_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Message</span>
              <textarea
                className={`${FIELD} min-h-32`}
                required
                maxLength={MAX_MESSAGE}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                aria-invalid={result && !result.ok ? true : undefined}
                aria-describedby={result && !result.ok ? errorId : undefined}
              />
            </label>
            {result && (
              <p id={errorId} role="alert" className="text-sm text-destructive">
                {result.text}
              </p>
            )}
            <Button type="submit" disabled={busy || !message.trim()}>
              {busy ? "Sending…" : "Send"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
