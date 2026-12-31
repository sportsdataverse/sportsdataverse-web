import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";
import { trendChoices } from "@lib/splitTrends";
import { calendarSpans, calendarMinimums } from "@lib/splitCalendar";
import type { scoringSplits } from "@lib/scoringSplits";
import SplitCalendar from "./SplitCalendar";

const link = textLink + " inline-flex min-h-11 items-center";
const number = (v:number|null) => v === null ? "Unavailable" : v.toFixed(2);
const options = [
  ["metric","Trend measure",trendChoices],
  ["span","Calendar days",calendarSpans],
  ["minimum","Minimum measured games per block",calendarMinimums],
] as const;

export default function SplitTrends({report}:{report:NonNullable<ReturnType<typeof scoringSplits>>}) {
  const { settings, periods, query } = report;
  const [early,late] = periods.map(p=>p.trend.summary.favorable_weekly_slope);
  return <section id="trends" tabIndex={-1} className={panel+" scroll-mt-24"}>
    <h3 className="text-lg font-bold">Weekly trends around the split</h3>
    <form action="/data/splits#trends" key={query().toString()} className="space-y-3">
      {[...query()].filter(([key])=>!Object.hasOwn(settings,key)).map(([key,value])=>
        <input key={key} type="hidden" name={key} value={value}/>)}
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map(([name,label,values])=><label key={name} className="grid min-w-0 content-end gap-1">{label}
          <select name={name} defaultValue={settings[name]} className={control+" min-h-11 min-w-0 max-sm:text-base"}>
            {values.map(v=><option key={v}>{v}</option>)}
          </select>
        </label>)}
      </div>
      <button type="submit" className={buttonVariants({className:"min-h-11"})}>Update trends</button>
    </form>
    <p>Each period uses its selected games. Compare the least squares slope against the median of all slopes between
      games on distinct dates. Both use actual elapsed days and need three known values.</p>
    <p>{settings.metric} · {periods[0].trend.summary.favorable} is favorable · {periods[0].trend.unit} per week.
      {settings.metric === "Rest advantage" && " Compare days off minus the opponent’s days off. A missing prior date for either club excludes that game."}
      {settings.metric === "Win credit" && " Wins count 100, ties 50 and losses zero."}</p>
    <div className="grid gap-3 md:grid-cols-2">{periods.map(({period,trend:{summary:s,influence}})=>
      <div key={period} className="space-y-2 rounded-md bg-muted p-3">
        <h4 className="font-semibold">{period} {report.pivot} · {s.measured} of {s.selected} measured · {s.missing} missing</h4>
        {s.measured>0 && <p>Observed {s.first_known} to {s.last_known}</p>}
        <p>Weekly slope {number(s.weekly_slope)} · Median slope {number(s.median_pair_slope)} ({s.usable_pairs} pairs)</p>
        {influence ? <p>Largest shift when omitting one game · {number(influence.change)} to {number(influence.reduced)}<br/>
          <a className={link} href={"/data/lookup?record="+influence.ref+"#record"}>{influence.date} vs. {influence.opponent}</a></p>
          : <p>Omission checks require a valid slope after removing a game.</p>}
      </div>)}</div>
    <p>{early === null || late === null ? "Both periods need valid slopes to compare." :
      "Change in favorable slope after the split · " + number(late-early) + " per week. Positive values indicate a better trend."}</p>
    <SplitCalendar periods={periods} settings={settings}/>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/splits?"+query()+"#trends"}>Link to trends</a>
      <a className={link} download href={"/data/splits/records.csv?"+query({detail:"trends"})}>Download trend games CSV</a>
      <a className={link} download href={"/data/splits/records.csv?"+query({detail:"calendar"})}>Download calendar windows CSV</a>
    </div>
  </section>;
}
