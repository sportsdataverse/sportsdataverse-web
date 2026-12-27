"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Mail } from "lucide-react";
import { LuGithub } from "react-icons/lu";
import { Button } from "@components/ui/button";
import { Input } from "@components/ui/input";

/**
 * The customer account forms (sign in, sign up, verify, reset, email link).
 * Every reply shown here is the server's fixed text: none says whether an
 * address has an account. Pages render these only while signupEnabled().
 */

type Reply = { ok: boolean; message?: string; email?: string };

async function post(path: string, body: Record<string, string>): Promise<Reply> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const out = (await res.json().catch(() => ({}))) as Reply;
    return { ok: res.ok, message: out.message, email: out.email };
  } catch {
    return { ok: false, message: "Network error. Try again." };
  }
}

const SIGNIN_CODES: Record<string, string> = {
  rate_limited: "Too many attempts. Wait a while and try again.",
  unavailable: "Sign-in is not available right now. Try again later.",
  // /account sends an email: owner sdv-db never saw prove its address here
  not_proved: "Sign in again to confirm your email address.",
};

/** The message for a known code only: never an inherited name such as `__proto__` from a URL. */
function codeText(code: string | null | undefined): string | undefined {
  return code && Object.hasOwn(SIGNIN_CODES, code) ? SIGNIN_CODES[code] : undefined;
}

/** What next-auth's `?error=` on /signin means to the visitor. */
function pageError(error: string | null): string | null {
  if (!error) return null;
  // the signIn callback refused: sdv-db did not accept this Google account's address
  if (error === "AccessDenied") return "That Google account can't sign in here. Use the email link below instead.";
  return codeText(error) ?? "Sign-in failed. Try again.";
}

function signInMessage(code: string | undefined): string {
  return codeText(code) ?? "That email and password don't match an account.";
}

/** Drops `?token=` from the address bar once the page holds it, so it is not left in history or a shared screenshot. */
function useHideToken() {
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }, []);
}

/** A full page load after sign-in, so every useSession() on the next page starts with the new session. */
function fullLoad(path: string) {
  window.location.assign(path);
}

function Status({ text, ok }: { text: string | null; ok?: boolean }) {
  if (!text) return null;
  return (
    <p role={ok ? "status" : "alert"} className={ok ? "text-sm text-foreground" : "text-sm text-destructive"}>
      {text}
    </p>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<"input">) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      <Input {...props} />
    </label>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function SignInPanel({
  google,
  callbackUrl,
  githubCallbackUrl = callbackUrl,
  error,
}: {
  google: boolean;
  callbackUrl: string;
  /** where a GitHub sign-in goes: members have no /account plan */
  githubCallbackUrl?: string;
  error: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(pageError(error));
  const [linkMsg, setLinkMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function password(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setPwMsg(null);
    const res = await signIn("password", {
      email: String(f.get("email") ?? ""),
      password: String(f.get("password") ?? ""),
      redirect: false,
    });
    if (res?.ok && !res.error) {
      fullLoad(callbackUrl);
      return;
    }
    setBusy(false);
    setPwMsg(signInMessage(res?.code));
  }

  async function emailLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await post("/api/account/magic-link", { email: String(f.get("email") ?? "") });
    setBusy(false);
    setLinkMsg({ text: r.message ?? (r.ok ? "Check your email." : "Something went wrong."), ok: r.ok });
  }

  return (
    <div className="space-y-6">
      <Panel title="Continue with">
        <div className="flex flex-wrap gap-3">
          {google ? (
            <Button type="button" variant="outline" disabled={busy} onClick={() => signIn("google", { callbackUrl })}>
              Google
            </Button>
          ) : null}
          <Button type="button" variant="outline" className="gap-2" disabled={busy} onClick={() => signIn("github", { callbackUrl: githubCallbackUrl })}>
            <LuGithub className="size-4" aria-hidden /> GitHub
          </Button>
        </div>
      </Panel>

      <Panel title="Email and password">
        <form onSubmit={password} className="space-y-4">
          <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required maxLength={1024} />
          <Status text={pwMsg} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={busy}>Sign in</Button>
            <Link href="/reset-password" className="text-sm text-primary underline-offset-4 hover:underline">
              Forgot your password?
            </Link>
          </div>
        </form>
      </Panel>

      <Panel title="Email me a sign-in link">
        <form onSubmit={emailLink} className="space-y-4">
          <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
          <Status text={linkMsg?.text ?? null} ok={linkMsg?.ok} />
          <Button type="submit" variant="outline" className="gap-2" disabled={busy}>
            <Mail className="size-4" aria-hidden /> Send link
          </Button>
        </form>
      </Panel>

      <p className="text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/signup" className="text-primary underline-offset-4 hover:underline">Create an account</Link>
        . {google ? "Google and email links need" : "An email link needs"} no password.
      </p>
    </div>
  );
}

/** Address only: sdv-db mails a link, and the password is chosen on that link's page. */
export function SignUpForm() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const r = await post("/api/account/register", { email: String(new FormData(e.currentTarget).get("email") ?? "") });
    setBusy(false);
    setMsg({ text: r.message ?? (r.ok ? "Check your email." : "Something went wrong."), ok: r.ok });
  }
  return (
    <Panel title="Create an account">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <Status text={msg?.text ?? null} ok={msg?.ok} />
        <Button type="submit" disabled={busy}>Email me a link</Button>
      </form>
    </Panel>
  );
}

function NewPassword({ label, onSubmit, busy }: { label: string; busy: boolean; onSubmit: (pw: string) => void }) {
  const [mismatch, setMismatch] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const pw = String(f.get("password") ?? "");
        setMismatch(pw !== String(f.get("confirm") ?? ""));
        if (pw === String(f.get("confirm") ?? "")) onSubmit(pw);
      }}
    >
      <Field label="Password (12 or more characters)" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={256} />
      <Field label="Password again" name="confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={256} />
      <Status text={mismatch ? "The passwords don't match." : null} />
      <Button type="submit" disabled={busy}>{label}</Button>
    </form>
  );
}

/** The verify link's page: choose the password, then sign straight in. */
export function VerifyEmailForm({ token }: { token: string }) {
  useHideToken();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // the account is made; sign in only once the page has said whose it is, so
  // someone sent another person's verify link sees the address first
  const [made, setMade] = useState<{ email: string; password: string } | null>(null);
  async function submit(password: string) {
    setBusy(true);
    setMsg(null);
    const r = await post("/api/account/verify-email", { token, password });
    setBusy(false);
    if (!r.ok || !r.email) {
      setMsg(r.message ?? "Something went wrong.");
      return;
    }
    setMade({ email: r.email, password });
  }
  if (made) {
    return (
      <Panel title="Account ready">
        <p className="text-sm">
          The account for <strong className="break-all">{made.email}</strong> is ready. If that is not your address,
          close this page.
        </p>
        <Button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const s = await signIn("password", { email: made.email, password: made.password, redirect: false });
            fullLoad(s?.ok && !s.error ? "/account" : "/signin");
          }}
        >
          Sign in
        </Button>
      </Panel>
    );
  }
  return (
    <Panel title="Choose a password">
      <NewPassword label="Create account" busy={busy} onSubmit={submit} />
      <Status text={msg} />
    </Panel>
  );
}

/** Without a token: ask for a link. With one: set the new password. */
export function ResetPasswordForm({ token }: { token: string | null }) {
  useHideToken();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Panel title="Password set">
        <p className="text-sm">
          <Link href="/signin" className="text-primary underline-offset-4 hover:underline">Sign in</Link> with your new password.
        </p>
      </Panel>
    );
  }
  if (token) {
    return (
      <Panel title="Set a new password">
        <NewPassword
          label="Set password"
          busy={busy}
          onSubmit={async (password) => {
            setBusy(true);
            const r = await post("/api/account/password-reset/confirm", { token, password });
            setBusy(false);
            if (r.ok) setDone(true);
            else setMsg({ text: r.message ?? "Something went wrong.", ok: false });
          }}
        />
        <Status text={msg?.text ?? null} />
      </Panel>
    );
  }
  return (
    <Panel title="Reset your password">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await post("/api/account/password-reset", { email: String(new FormData(e.currentTarget).get("email") ?? "") });
          setBusy(false);
          setMsg({ text: r.message ?? (r.ok ? "Check your email." : "Something went wrong."), ok: r.ok });
        }}
      >
        <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <Status text={msg?.text ?? null} ok={msg?.ok} />
        <Button type="submit" disabled={busy}>Email me a reset link</Button>
      </form>
    </Panel>
  );
}

/** The email link's page. Only this button spends the token, so a mail scanner's fetch doesn't. */
export function MagicLinkConfirm({ token, email, unavailable = false }: { token: string; email: string | null; unavailable?: boolean }) {
  useHideToken();
  const [busy, setBusy] = useState(false);
  // true: the link was refused; a string: why it could not be used right now
  const [failed, setFailed] = useState<boolean | string>(false);
  if (!email && unavailable) {
    // sdv-db could not check the link (busy or down): the link may well be fine
    return (
      <Panel title="Sign in">
        <p role="alert" className="text-sm text-destructive">
          We can&apos;t check sign-in links right now. Open the link from your email again in a few minutes.
        </p>
      </Panel>
    );
  }
  if (!email) {
    return (
      <Panel title="Sign in">
        <p role="alert" className="text-sm text-destructive">
          This link is invalid, used or expired.{" "}
          <Link href="/signin" className="underline underline-offset-4">Ask for a new one</Link>.
        </p>
      </Panel>
    );
  }
  return (
    <Panel title="Sign in">
      <p className="text-sm">
        This link signs you in as <strong className="break-all">{email}</strong>. If that is not your address, close
        this page.
      </p>
      <Button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const s = await signIn("magic-link", { token, redirect: false });
          if (s?.ok && !s.error) {
            fullLoad("/account");
            return;
          }
          setBusy(false);
          setFailed(codeText(s?.code) ?? true);
        }}
      >
        Sign in to SportsDataverse
      </Button>
      {typeof failed === "string" ? (
        <p role="alert" className="text-sm text-destructive">
          {failed}
        </p>
      ) : failed ? (
        <p role="alert" className="text-sm text-destructive">
          This link is invalid, used or expired.{" "}
          <Link href="/signin" className="underline underline-offset-4">Ask for a new one</Link>.
        </p>
      ) : null}
    </Panel>
  );
}
