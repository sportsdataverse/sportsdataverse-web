import Holdout from "./Holdout";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import CodeSnippet from "@components/site/CodeSnippet";
import { fieldGoal as model, reportChecksum, reproduce, scorecard, validationRows } from "@lib/publicModels";
import { license } from "@lib/publicData";

export const metadata = { title: "College football field goal model" };

const metrics = ["Brier", "Calibration slope", "Distance from 1", "Predicted makes", "Observed makes", "Gap (pp)"] as const;
const link = textLink + " inline-flex min-h-11 items-center";

function ValidationTable() {
  return <table className="w-full text-right text-sm tabular-nums max-sm:text-xs">
    <caption className="sr-only">Field goal scores by recipe on held-out seasons</caption>
    <thead>
      <tr>
        <th scope="col" className="text-left">Metric</th>
        {validationRows.map((row, i) => <th key={row.Recipe} scope="col" className="pb-2 pl-2">
          {i === 0 ? "Current" : "Previous"}
          <span className="block whitespace-nowrap font-normal">{row.Recipe}</span>
        </th>)}
      </tr>
    </thead>
    <tbody>
      {metrics.map(metric => <tr className="border-t" key={metric}>
        <th scope="row" className="py-2 text-left font-medium">{metric}</th>
        {validationRows.map(row => <td className="pl-2" key={row.Recipe}>{row[metric]}</td>)}
      </tr>)}
    </tbody>
  </table>;
}

export default function ModelsPage() {
  const change = scorecard.currentMinusPrevious;
  return <PublicDataPage current="models" title="Field goal probability"
    intro="How often would a college football kicker make a field goal from this spot in this rule era?">
    <section className={panel}>
      <p className="text-sm font-semibold text-primary">College football · Model card · {model.version}</p>
      <h2 className="text-2xl font-bold">From field position to make probability</h2>
      <p>The model fits a binary outcome, made or missed, using XGBoost 3.2.0.
        It uses yards to goal and four rule eras (2004–06, 2007–13, 2014–20 and 2021 onward).
        Within each era the estimated probability can stay flat or decrease as distance increases.
        The previous recipe allowed it to rise.</p>
      <p>Training covered {model.attempts.toLocaleString("en-US")} attempts from {model.from} through {model.through},
        with 1–55 yards to goal. The released fit includes every season in that window.</p>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={link} href="#validation">Compare recipes</a>
        <a className={link} href="#holdout">Review a frozen fit</a>
        <a className={link} href={model.card}>Download the public model card</a>
      </div>
    </section>
    <section id="validation" className={panel + " scroll-mt-24"}>
      <h2 className="text-2xl font-bold">Validation · {model.folds} held-out seasons</h2>
      <p>Each season from {model.from} through {model.through} took a turn as the holdout.
        Both recipes trained on the other {model.folds - 1} seasons and scored the same excluded season in each split.</p>
      <ValidationTable/>
      <p className="text-sm">Gap is predicted minus observed in percentage points (pp).
        Negative values mean the model underestimated the make rate. We round after calculating differences.</p>
      <h3 className="font-bold">What changed</h3>
      <p>Brier score fell by {Math.abs(change.brier).toFixed(7)}. This score measures the mean squared error
        between a probability and the outcome, a make (1) or miss (0). Lower is better.</p>
      <p>The calibration slope moved {change.slopeDistance.toFixed(4)} farther from 1.
        Both slopes are below 1, suggesting the predictions were too spread out.
        The average prediction got closer to the make rate, but it can hide larger errors at specific distances.</p>
      <h3 className="font-bold">Limitations</h3>
      <p>These folds helped tune the model, so they provide no independent future-season test.
        Only 39 attempts had a kick length of 61 yards or more. The model gives all kicks that long the same
        probability within an era. It does not account for individual kickers or weather.</p>
    </section>
    <Holdout/>
    <section className={panel}>
      <h2 className="text-xl font-bold">Reproduce the scorecard</h2>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={link} download={`fg-scorecard-${model.version}.json`}
          href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(scorecard, null, 2))}>Download scorecard JSON</a>
        <a className={link} href={model.report}>Download source report</a>
        <a className={link} download="fg_model.refit_checks.json.sha256"
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(reportChecksum)}>Download report checksum</a>
      </div>
      <p className="text-sm">Source report SHA-256 <code className="block break-all">{model.checksum}</code></p>
      <p>Run this Python 3 example to verify the source report and compute the comparison from its aggregate scores.</p>
      <CodeSnippet code={reproduce} label="Reproduce field goal scores" format="Python" rows={9}/>
      <p className="text-sm">Adapted from the <a className={textLink} href={model.report}>SportsDataverse validation results</a>
        {" "}· <a href={license} className={textLink}>CC BY 4.0</a></p>
    </section>
    <a className={link} href="/data/relationships">Explore associations between NBA team measures</a>
  </PublicDataPage>;
}
