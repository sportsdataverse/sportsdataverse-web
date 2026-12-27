import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import ResultTable from "@components/site/ResultTable";
import { fieldGoal as model, reproduce, validationRows } from "@lib/publicModels";
import { license } from "@lib/publicData";

export const metadata = { title: "College football field goal model" };

export default function ModelsPage() {
  return <PublicDataPage current="models" title="Field goal probability"
    intro="How often would a college football kicker make a field goal from this spot in this rule era?">
    <section className={panel}>
      <p className="text-sm font-semibold text-primary">College football · Model card · {model.version}</p>
      <h2 className="text-2xl font-bold">From field position to make probability</h2>
      <p>The model fits a binary outcome, made or missed, using XGBoost 3.2.0.
        It uses yards to goal and one of four eras ending in 2006, 2013, 2020 or later.
        Within each era the estimated probability can stay flat or decrease as distance increases.</p>
      <p>Training covered {model.attempts.toLocaleString("en-US")} attempts from {model.from} through {model.through},
        with 1–55 yards to goal. The released fit includes every season in that window.</p>
      <div className="flex flex-wrap gap-5 text-sm">
        <a className={textLink} href="#validation">Read the validation report</a>
        <a className={textLink} href={model.card}>Download the public model card</a>
      </div>
    </section>
    <section id="validation" className={panel + " scroll-mt-24"}>
      <h2 className="text-2xl font-bold">Validation · {model.folds} held-out seasons</h2>
      <p>Each season from {model.from} through {model.through} took a turn as the holdout.
        Each fit trained on the other 22 seasons and scored the excluded season. Both recipes used the same splits.</p>
      <ResultTable rows={validationRows}/>
      <p>Brier score is the mean squared error of the predicted probability against a make (1) or miss (0).
        Lower is better. A calibration slope near 1 means the spread of probabilities matches outcomes more closely.</p>
      <p>The revised recipe slightly reduced Brier score. Both versions predicted the overall make rate
        within 0.03 percentage points. That average can hide larger errors at specific distances.</p>
      <h3 className="font-bold">Limitations</h3>
      <p>These folds helped tune the model, so they provide no independent future-season test.
        Only 39 attempts were from 61 yards or longer. The model does not account for individual kickers or weather.</p>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Reproduce the scorecard</h2>
      <p>Run this Python example to verify the report checksum and read the published aggregate scores.</p>
      <pre className="overflow-auto rounded-md bg-muted p-3 text-sm">{reproduce}</pre>
      <p className="text-sm">Adapted from the <a className={textLink} href={model.report}>SportsDataverse validation results</a>
        {" "}· <a href={license} className={textLink}>CC BY 4.0</a></p>
    </section>
  </PublicDataPage>;
}
