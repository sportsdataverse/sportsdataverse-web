"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import type { Plan } from "@lib/staffPlan";
import ResultTable from "./ResultTable";

function Scenario({ title, data }: { title: string; data: Plan["baseline"] }) {
  return <article className="min-w-0 space-y-2 rounded-lg border p-4">
    <h3 className="font-medium">{title} · {data.continuity}% of 200 minutes retained by current players</h3>
    {!!data.unassigned && <p role="alert">Incomplete rotation. {data.unassigned} minutes cannot be covered.</p>}
    {data.needs.some(n => n["Over budget"]) && <p role="alert">Requested minutes exceed capacity. Projections respect the available minutes.</p>}
    <ResultTable rows={data.needs} />
    {data.rows.length > 0 && <ResultTable rows={data.rows} />}
  </article>;
}

type Rotation = NonNullable<Plan["rotation"]>;
type Props = {
  plan: Plan; editable: boolean; disabled: boolean;
  rotate: (minutes: number[]) => Promise<Rotation["rows"] | undefined>;
  calculate: (active: string[]) => Promise<Plan["baseline"] | undefined>;
};

function RotationPlan({ data, editable, disabled, rotate }: Pick<Props, "editable" | "disabled" | "rotate"> & { data: Rotation }) {
  const [rows, set] = useState<Rotation["rows"] | undefined>(data.rows);
  return <section className="space-y-3 rounded-lg border p-4">
    <h3 className="text-lg font-semibold">Regulation rotation</h3>
    <p className="text-sm">Allocate 40 minutes across the approved units. Minutes are per lineup.
      {data.game ? ` Final minutes come from game ${data.game} as of ${data.asOf}. Blank minutes are unknown.` : " No final game has been supplied."}
    </p>
    <form onChange={() => set(undefined)} onSubmit={async event => {
      event.preventDefault();
      if (!editable) return;
      const minutes = new FormData(event.currentTarget).getAll("minutes").map(Number);
      set(await rotate(minutes));
    }}>
      <fieldset className="space-y-2" disabled={disabled}>
        {data.units.map((unit,i) => <label className="flex items-center justify-between gap-3 text-sm" key={i}>
          {unit.names}
          <input name="minutes" type="number" min={0} max={40} required defaultValue={unit.minutes}
            readOnly={!editable} className="w-20 rounded border bg-background p-2" />
        </label>)}
        {editable && <Button type="submit">Check rotation</Button>}
      </fieldset>
    </form>
    {rows && <ResultTable rows={rows} />}
    {editable && <p className="text-sm">Changes stay in this view. Record the plan in the private report notes to share it.</p>}
  </section>;
}

export default function StaffPlan({ plan, editable, disabled, calculate, rotate }: Props) {
  const [scenarios, set] = useState<Plan["baseline"][]>([]);
  return <section className="min-w-0 space-y-4">
    <h2 className="text-xl font-semibold">Roster scenarios</h2>
    <p className="text-sm">Roster {plan.version} · {plan.asOf} · Fit model {plan.model}. Minutes use requested shares with a 40-minute cap per position. Primary roles project at least 20 minutes. Transfer fit is an approved score out of 100.</p>
    <Scenario title="Frozen roster" data={plan.baseline} />
    {plan.rotation && <RotationPlan data={plan.rotation} editable={editable} disabled={disabled} rotate={rotate} />}
    {plan.fits.length > 0 && <section className="space-y-3">
      <h3 className="font-semibold">Individual program fit</h3>
      <p className="text-sm">Preference points combine estimated minutes (0–40), a positional opening (25), level match (20 less 5 per level away) and historical transfer volume (5 per annual arrival, capped at 15). This score does not predict success.</p>
      {plan.fits.map((fit, i) => <details key={i} className="rounded-lg border p-3">
        <summary className="cursor-pointer">{fit.athlete} · {fit.position} · Programs as of {fit.asOf}</summary>
        <p className="my-3 text-sm">Observed minutes per game {fit.observed ?? "unavailable"} · Preferred program level {fit.preferredLevel} of 5 · Future minutes are estimates.</p>
        <ResultTable rows={fit.rows} />
      </details>)}
    </section>}
    {editable && <form onSubmit={async event => {
      event.preventDefault();
      const result = await calculate(new FormData(event.currentTarget).getAll("active").map(String));
      if (result) set(prev => [result, ...prev].slice(0, 3));
    }}>
      <fieldset disabled={disabled} className="space-y-3">
        <legend>Select eligible players for an alternative</legend>
        <div className="grid gap-2 text-sm md:grid-cols-2">
          {plan.choices.map(p => <label key={p.id} className="flex items-center gap-2">
            <input type="checkbox" name="active" value={p.id} defaultChecked={p.origin === "roster"} />
            {p.name} · {p.position} · {p.origin}
          </label>)}
        </div>
        <Button type="submit">Compare roster</Button>
        <p className="text-sm">Only the last three alternatives appear here. They clear when this report reloads.</p>
      </fieldset>
    </form>}
    {scenarios.map((data, i) => <Scenario key={i} title={"Alternative " + (i + 1)} data={data} />)}
  </section>;
}
