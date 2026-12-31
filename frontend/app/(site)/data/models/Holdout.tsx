import { panel, textLink } from "@components/site/PublicDataPage";
import sample from "@content/modelHoldout.json";
import { archive } from "@lib/publicData";

const percent = (rate: number) => (rate * 100).toFixed(1) + "%";
const manifest = {
  ...sample, sourceRoot: archive + "/releases/download/",
  baseline: "Every prediction equals the training make rate.",
  calibrationRule: "20 percentage point bins, lower bound inclusive. Last bin includes 100%.",
  score: "Mean squared probability error. Removing one largest squared error holds all other predictions fixed.",
};

function Breakdown({ title, groups }: { title: string; groups: typeof sample.calibration }) {
  return <details>
    <summary className="cursor-pointer py-3 font-semibold">{title}</summary>
    <ul className="divide-y">{groups.map(group => <li className="py-2" key={group.label}>
      <strong>{group.label}</strong> · {group.attempts} attempts
      {group.predicted === null || group.observed === null || group.brier === null
        ? <p>{group.attempts ? "Below the reporting threshold" : "No attempts in this group"}</p>
        : <p>Predicted {percent(group.predicted)} · Observed {percent(group.observed)} · Brier {group.brier.toFixed(4)}</p>}
    </li>)}</ul>
  </details>;
}

export default function Holdout() {
  const { training, evaluation } = sample;
  return <section id="holdout" className={panel + " scroll-mt-24 text-sm tabular-nums"} tabIndex={-1}>
    <h2 className="text-xl font-bold">Frozen fit · 2026 season sample</h2>
    <p>We refit the {sample.recipe} recipe using the 2024 and 2025 seasons, then froze its weights before scoring
      the available 2026 attempts. The recipe itself was tuned using 2026 data. This retrospective exercise cannot
      establish future performance of the released model.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {[training, evaluation].map((s, i) => <div key={s.first} className="rounded-md bg-muted p-3">
        <h3 className="font-semibold">{i ? "Evaluation" : "Training"}</h3>
        <p>{s.first} to {s.last} UTC</p>
        <p>{s.attempts} attempts · {s.games} games</p>
      </div>)}
    </div>
    <p>{sample.sharedGames} game identifiers shared across the split. The build rejects any overlap.
      Dates use scheduled kickoffs. Eligibility covers 1–55 yards to goal.</p>
    <p><strong>Brier {sample.brier.toFixed(5)}</strong> · Predicting the training make rate ({percent(sample.baselineRate)})
      on every attempt scores {sample.baselineBrier.toFixed(5)}. Removing one attempt with the largest squared error
      reduces the model score to {sample.withoutLargestError.toFixed(5)}.</p>
    <p>Estimates require {sample.minimum} attempts per group. Probability bins include their lower boundary.
      The final bin includes 100%.</p>
    <Breakdown title="Calibration by predicted make probability" groups={sample.calibration}/>
    <Breakdown title="Error by yards to goal" groups={sample.yardage}/>
    <a className={textLink + " inline-flex min-h-11 items-center"} download="fg-holdout-2026.json"
      href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(manifest, null, 2))}>
      Download evaluation manifest (JSON)
    </a>
    <p className="text-muted-foreground">{sample.attribution}</p>
  </section>;
}
