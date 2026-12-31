import type { commonOpponents } from "@lib/commonOpponents";
import { rests, strengths, venues } from "@lib/opponentPairs";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";
import ScheduleWeights from "./ScheduleWeights";

type Report = NonNullable<ReturnType<typeof commonOpponents>>;
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";

export default function OpponentPairs({ report }: { report: Report }) {
  const { first, second, rules, query, start, through, matching: { pairs, gap, excluded, sample } } = report;
  const controls = [
    { key: "venue", label: "Venue pairing", choices: venues },
    { key: "rest", label: "Rest between games", choices: rests },
    { key: "strength", label: "Opponent win rate", choices: strengths },
  ] as const;
  return <div id="matched" tabIndex={-1} className="scroll-mt-24 space-y-4">
    <section className={panel}>
      <h2 className="text-xl font-bold">Pair games by date</h2>
      <p>Start with the shared opponents above. Compare {first.code} minus {second.code} from {rules.from || start} through {through}.
        Opponent records include all completed games through that cutoff, with half a win for a tie.</p>
      <form action="/data/opponents#matched" key={query().toString()} className="space-y-3">
        {[...query()].filter(([key]) => !Object.hasOwn(rules,key)).map(([key,value]) =>
          <input type="hidden" key={key} name={key} value={value}/>)}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid min-w-0 gap-1">Start date
            <input name="from" className={input} type="date" min={start} max={through} defaultValue={rules.from}/>
          </label>
          <label className="grid min-w-0 gap-1">Maximum days apart
            <input name="days" type="number" required min="0" max="366" className={input} defaultValue={rules.days}/>
          </label>
          {controls.map(({key,label,choices}) => <label key={key} className="grid min-w-0 gap-1">{label}
            <select name={key} className={input} defaultValue={rules[key]}>
              {choices.map(option => <option key={option}>{option}</option>)}
            </select>
          </label>)}
        </div>
        <p>Consecutive games are one calendar day apart. Rested means two or more days.
          Unknown previous dates form a separate group under Any and are excluded by other rest rules.</p>
        <button className={buttonVariants({ className: "min-h-11" })}>Apply pairing rules</button>
      </form>
      <p>For each opponent, take the closest available games first, breaking ties by sorted archive IDs.
        Each game can appear once. This greedy rule may leave games unmatched.</p>
      <p role="status" className="font-bold">{pairs.length} pairs · {report.one.count + report.two.count - 2 * pairs.length} games excluded
        {gap === null ? " · Try a wider interval" : " · Mean margin gap " + gap.toFixed(2) + " points"}</p>
      {excluded.size > 0 && <ul className="list-inside list-disc" aria-label="First exclusion per game">
        {[...excluded].map(([reason,n]) => <li key={reason}>{reason} · {n}</li>)}
      </ul>}
      {pairs.length > 0 && <details>
        <summary className="cursor-pointer py-3 font-medium">Review matched games</summary>
        <ol className="divide-y">{pairs.map(({a,b,days}) => <li key={a.ref} className="py-2">
          <strong>Against {a.opponent} · {days} days apart</strong>
          <div className="grid sm:grid-cols-2">{[a,b].map(g => <a key={g.ref} className={link}
            href={"/data/lookup?record=" + g.ref + "#record"}>
            {g.code} · {g.date} · {g.side} · {g.rest} · {g.scored}–{g.allowed}
          </a>)}</div>
        </li>)}</ol>
      </details>}
      <div className="flex flex-wrap gap-x-4">
        <a className={link} href={"/data/opponents?" + query() + "#matched"}>Link to matched sample</a>
        <a className={link} href={"/data/opponents?" + query({team:second.code,other:first.code}) + "#matched"}>Reverse pairing</a>
        {pairs.length > 0 && <a className={link} download href={"/data/opponents/results.csv?" + query({detail:"pairs"})}>
          Download matched games CSV</a>}
      </div>
    </section>
    <ScheduleWeights games={sample} first={first.code} second={second.code}
      href={"/data/opponents/results.csv?" + query({detail:"weights"})}/>
  </div>;
}
