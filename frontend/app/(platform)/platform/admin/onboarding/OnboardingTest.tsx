"use client";

import { useRef, useState } from "react";
import { checkoutLabels, sandboxPlan, type SandboxPlan } from "@lib/checkoutRehearsal";
import {
  admitted, advance, checkpoint, destinations, invitation, nextStep, onboardingReceipt, plans, resume, scenarios,
  type Game, type Scenario, type Session,
} from "@lib/onboardingTest";

const key = "sdv.admin.onboarding.v1";
const card = "grid min-w-0 content-start gap-4 rounded-xl border bg-card p-5";
const control = "min-h-11 max-w-full rounded-md border bg-background px-3 py-2 text-sm font-medium";
const action = "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground";
const title = "text-lg font-bold";
const steps = ["Test sign-in", "Review plan", "Test checkout", "First historical request", "Complete"];

type Props = { revision: string; request: string; rows: Game[] };

export default function OnboardingTest({ revision, request, rows }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [scenario, setScenario] = useState<Scenario>("approved");
  const [destination, setDestination] = useState<string>(destinations[0]);
  const [plan, setPlan] = useState<SandboxPlan>("scale");
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState("");
  const checkout = session?.checkout;
  const offer = sandboxPlan(checkout?.plan ?? plan);
  const step = nextStep(session);

  function save(next: Session | null) {
    setSession(next);
    if (step !== nextStep(next) || checkout?.phase !== next?.checkout.phase) {
      requestAnimationFrame(() => heading.current?.focus());
    }
    setNotice("");
    try {
      if (next && next.events.length > 256) {
        localStorage.removeItem(key);
        setNotice("This test has reached the saved step limit. Download the receipt before closing this tab.");
      } else if (next) localStorage.setItem(key, checkpoint(next));
      else localStorage.removeItem(key);
    } catch {
      setNotice("Browser storage unavailable. Progress can only be shown in this tab.");
    }
  }

  function restore() {
    try {
      const saved = resume(localStorage.getItem(key), revision, rows);
      if (!saved) return setNotice("No compatible test found. Start a new rehearsal with the current agreement.");
      setPlan(saved.checkout.plan);
      setDestination(saved.destination);
      setScenario("approved");
      setSession(saved);
      requestAnimationFrame(() => heading.current?.focus());
      setNotice("Restored the last test on this browser.");
    } catch {
      setNotice("Browser storage unavailable. Start a new test.");
    }
  }

  function signIn() {
    const result = invitation(scenario, destination);
    if (!result.accepted) return setNotice(result.message);
    save(admitted(plan, result.destination));
  }

  function act(event: Parameters<typeof advance>[1]) {
    if (!session) return;
    const next = advance(session, event, revision, rows);
    if (event === "verify" && !next.verified) return setNotice("Sample check failed. Review the pinned 2025 data.");
    save(next);
  }

  return <section className="grid min-w-0 gap-5 [overflow-wrap:anywhere]">
    <header>
      <p className="text-sm font-bold uppercase tracking-wide text-primary">Sandbox · Launch held</p>
      <h1 className="mt-1 text-2xl font-bold">Rehearse paid onboarding</h1>
      <p className="mt-2 text-muted-foreground">Simulate sign-in, billing and a historical read. This test sends no invitations,
        charges or API requests. Only test choices and steps are saved in this browser.</p>
    </header>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
      <div className="grid min-w-0 content-start gap-4">
        {!session && <div className={card}>
          <h2 className={title} tabIndex={-1} ref={heading}>Pilot invitation</h2>
          <label className="grid gap-1">Test account
            <select className={control} value={scenario} onChange={e => { setScenario(e.target.value as Scenario); setNotice(""); }}>
              {Object.entries(scenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1">Return after sign-in
            <select className={control} value={destination} onChange={e => setDestination(e.target.value)}>
              {destinations.map(path => <option key={path}>{path}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={action} onClick={signIn}>Simulate sign-in</button>
            <button className={control} onClick={restore}>Resume saved test</button>
          </div>
        </div>}
        {session && checkout && <div className={card}>
          <h2 className={title} tabIndex={-1} ref={checkout.entitled ? undefined : heading}>Sandbox membership</h2>
          <p>Approved pilot · Return to <code>{session.destination}</code></p>
          {!session.agreement && <label className="grid gap-1">Test plan
            <select className={control} value={checkout.plan} onChange={e => save(admitted(e.target.value as SandboxPlan, session.destination))}>
              {plans.map(id => <option key={id} value={id}>{sandboxPlan(id).name}</option>)}
            </select>
          </label>}
          <div className="rounded-lg bg-primary/5 p-4">
            <p className="font-semibold">{checkout.taxNotice}</p>
            <p>{offer.monthlyCalls.toLocaleString("en-US")} calls per month · {offer.perMinute} per minute · {offer.maxRows.toLocaleString("en-US")} rows per page</p>
          </div>
          {!session.agreement ? <>
            <p>Test agreement {revision} covers the simulated monthly plan. Accepting it here creates no contract.</p>
            <button className={action} onClick={() => act("consent")}>Accept test agreement</button>
          </> : <>
            <p role="status">{checkout.message}</p>
            <div className="flex flex-wrap gap-2">
              {checkout.allowed.map(event => <button key={event}
                className={["submit", "return", "paid", "refresh"].includes(event) && !checkout.entitled ? action : control}
                onClick={() => act(event)}>
                {event === "paid" && checkout.entitled ? "Replay payment event" : checkoutLabels[event]}
              </button>)}
            </div>
          </>}
        </div>}
        {session && checkout?.entitled && <div className={card}>
          <h2 className={title} tabIndex={-1} ref={heading}>First historical request</h2>
          <p>Set <code>SDV_API_KEY</code> in your own environment when approved. Keep keys out of this page.
            The check below uses three archived games from the 2025 men’s college basketball schedule.</p>
          <code className="whitespace-pre-wrap rounded-md bg-background p-3 text-sm">{request}</code>
          {session.verified
            ? <p role="status">Verified three sample rows. {rows[0].home_display_name} beat {rows[0].away_display_name} {rows[0].home_score}–{rows[0].away_score}.</p>
            : <button className={action} onClick={() => act("verify")}>Verify historical sample</button>}
        </div>}
        {notice && <p role="status" className="font-medium">{notice}</p>}
      </div>
      <div className={card}>
        <h2 className={title}>Test progress</h2>
        <ol className="grid gap-2">{steps.map((label, index) => <li key={label}
          aria-current={label === step ? "step" : undefined}
          className={label === step ? "font-bold text-primary" : "text-muted-foreground"}>
          {index + 1}. {label}{index < steps.indexOf(step) && " · Done"}
        </li>)}</ol>
        {session && checkout && <>
          <p className="border-t pt-4 text-sm">{offer.name} · {checkout.phase}<br/>
            Agreement · {session.agreement || "Awaiting consent"}<br/>
            Test sessions · {checkout.sessions}<br/>
            Membership changes · {checkout.membershipChanges}<br/>
            Ignored duplicates · {checkout.duplicateEvents}</p>
          <a className={control + " text-center"} download="onboarding-test.json"
            href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(onboardingReceipt(session), null, 2))}>
            Download test receipt
          </a>
          <button className={control} onClick={() => save(null)}>Clear test and restart</button>
        </>}
        <p className="text-sm text-muted-foreground">A signed-in purchase still needs verification in an approved test environment.</p>
      </div>
    </div>
  </section>;
}
