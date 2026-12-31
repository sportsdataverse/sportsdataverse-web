import ExtractionPlanner from "@components/site/ExtractionPlanner";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { fmtCalls as fmt } from "@lib/tiers";
import { planCatalog, verifiedCatalog } from "@lib/planCatalog";
import { jobCapacity, jobEstimate, readBudget, budgetLink, budgetCsv, jobNames, fields, maxima, examples, type BudgetQuery } from "@lib/jobBudget";

export const metadata = { title: "API job budget" };
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";

export default async function BudgetPage({ searchParams }: { searchParams: Promise<BudgetQuery> }) {
  const query = await searchParams;
  const request = readBudget(query);
  if (!request) return <div className="mx-auto max-w-4xl space-y-4 px-4">
    <PageHeader compact title="API job budget">Use whole numbers within the listed ranges and give at least one job a positive row count.</PageHeader>
    <a className={link} href="/data/budget">Reset to nightly reports</a>
  </div>;
  const plans = await planCatalog();
  const verified = verifiedCatalog(plans);
  const reports = plans.map(p => jobEstimate(p, request));
  const selected = plans.find(p => p.name === query.plan)?.name;
  const current = budgetLink(request, selected);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="API job budget">
      See how up to three historical REST jobs share a monthly quota and a per-minute limit. No API key needed.
    </PageHeader>
    <div className="flex flex-wrap gap-x-5 text-sm">
      {Object.entries(examples).map(([name, jobs]) => <a className={link} key={name}
        href={budgetLink({ jobs, page: 1000, reserve: 10, retries: 0 })}>{name}</a>)}
    </div>
    <form key={current} method="get" action="/data/budget#estimate" className={panel}>
      {selected && <input type="hidden" name="plan" value={selected} />}
      <h2 className="text-xl font-bold">Monthly schedule</h2>
      <p className="text-sm">Set rows to zero to skip a job. Count only the days it runs in the month.</p>
      {request.jobs.map((job, i) => <fieldset key={i} className="grid min-w-0 grid-cols-2 gap-3 border-t pt-2 sm:grid-cols-3">
        <legend className="pr-3 font-bold">{jobNames[i]}</legend>
        {fields.map((field, j) => <label key={j} className={"grid min-w-0 gap-1 text-sm " + (!j ? "max-sm:col-span-2" : "")}>
          {field}<input className={input} type="number" inputMode="numeric" required min={j ? 1 : 0} max={maxima[j]}
            name={"j" + i + j} defaultValue={job[j]} />
        </label>)}
      </fieldset>)}
      <div className="grid gap-3 border-t pt-4 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm">Route page size
          <input className={input} type="number" inputMode="numeric" required min={1} max={100000} name="page" defaultValue={request.page} /></label>
        <label className="grid min-w-0 gap-1 text-sm">Retry allowance (%)
          <input className={input} type="number" inputMode="numeric" required min={0} max={100} name="retries" defaultValue={request.retries} /></label>
        <label className="grid min-w-0 gap-1 text-sm">Reserve both limits (%)
          <input className={input} type="number" inputMode="numeric" required min={0} max={90} name="reserve" defaultValue={request.reserve} /></label>
      </div>
      <button className={buttonVariants({ className: "min-h-11" })}>Calculate budget</button>
    </form>
    <section id="estimate" tabIndex={-1} className="scroll-mt-24 space-y-4">
      <h2 className="text-2xl font-bold">Plan comparison</h2>
      <p className="text-sm">{verified ? "Using published plan limits." : "Using fallback limits. Confirm current limits before scheduling."}
        {" "}Each estimate uses the smaller of your route page size and the plan cap. Prices are monthly in USD.
        Check eligibility and dataset access on <a className={textLink} href="/pricing">pricing</a>.</p>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={link} href={current}>Link to calculated budget</a>
        <a className={link} href={current.replace("/budget?", "/budget/adoption?").split("#")[0]}>Forecast adoption and costs</a>
        <a className={link} download="api-job-budget.csv" href={"data:text/csv;charset=utf-8," + encodeURIComponent(budgetCsv(plans, request))}>Download job breakdown (CSV)</a>
      </div>
      <SquareSeries metric="Quota %" label="plan" rows={reports.map(r => ({
        plan: r.plan.label, "Quota %": Number((100 * r.month / r.plan.monthlyCalls).toPrecision(4)),
      }))} />
      <p className="text-sm">The chart shows each monthly quota used before reserves, including retries. Each burst assumes one run per active job in the same minute.
        Compare with separate starts if your jobs can run at different times.</p>
      <section id="capacity" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-bold">How many rows can each job handle?</h2>
        <p className="text-sm">Choose a plan to see each job. Change one job at a time, holding the others fixed.
          Zero means no positive run fits. Separate starts assume no overlap. These are upper bounds, not guaranteed schedules.</p>
        <div className="grid items-start gap-4 md:grid-cols-2">
          {reports.map(r => (
            <article className={panel + " scroll-mt-24 text-sm tabular-nums"} key={r.plan.name}
              tabIndex={-1} id={r.plan.name}>
              <h3 className="flex flex-wrap items-baseline justify-between gap-2 font-bold">
                <span className="text-xl">{r.plan.label}</span>
                <span>{r.plan.priceFrom && "From "}${r.plan.priceUsd} per month</span>
              </h3>
              <p className="border-l-2 border-primary pl-3 font-semibold">{r.issues.join(" · ") || "Within modeled limits"}</p>
              <p>{fmt(r.month)} of {fmt(r.capacity)} calls · {fmt(Math.abs(r.remaining))} {r.remaining < 0 ? "over" : "left"}</p>
              <p>Combined burst {fmt(r.peak)} · Separate {fmt(r.staggered)} · Budget {fmt(r.rate)}/min</p>
              <a className={link} href={selected === r.plan.name
                ? budgetLink(request).replace("#estimate", "#" + r.plan.name)
                : budgetLink(request, r.plan.name)}>
                {selected === r.plan.name ? "Hide " : ""}{r.plan.label} row capacity
              </a>
              {selected === r.plan.name && <div>
                <p className="font-semibold">Job breakdown · {fmt(r.size)} rows per page</p>
                <p>Busiest day {fmt(r.daily)} calls · {r.minutes === null ? "No rate budget" : "Allow at least " + fmt(r.minutes) + " min for the combined burst"}</p>
                <p className="mt-2 text-muted-foreground">{r.plan.audience}</p>
                <ul className="divide-y text-sm tabular-nums">{r.details.map((d, i) => {
                  const c = jobCapacity(r, request, i);
                  return <li key={d.job} id={r.plan.name + "-" + i} tabIndex={-1} className="scroll-mt-24 py-3">
                    <p>{d.rows ? fmt(d.pages) + " pages · " + fmt(d.calls) + " calls per run · " + fmt(d.month) + " monthly" : "Job disabled"}</p>
                    <strong>{d.job} · {fmt(c.together)} rows together</strong> · {fmt(c.separate)} with separate starts
                    <p>{c.limit} · {fmt(Math.abs(c.change))} rows {c.change < 0 ? "over" : "to spare"} per run</p>
                    <p>Calls available per run after other jobs · month {c.monthly} · day {c.daily} · minute {c.minute}</p>
                    {c.link && <a className={link} href={c.link}>Try {d.job} at {fmt(c.together)} rows</a>}
                  </li>;
                })}</ul>
              </div>}
            </article>
          ))}
        </div>
      </section>
      <details className={panel}>
        <summary className="cursor-pointer py-3 font-semibold">How to read this estimate</summary>
        <p>Each page costs one call. We round partial pages and extra retries up per run, then multiply by runs and active days.
          We round available calls down after setting aside your reserve.</p>
        <p>The busiest day assumes all jobs are active. The burst estimate excludes simultaneous runs of the same job.
          Timing, endpoint caps, discovery requests and other account activity can change actual usage.
          This calculator does not run jobs, test access or start a subscription.</p>
        <a href="/data/practice" className={link}>Practice paging with fictional scores</a>
      </details>
    </section>
    <ExtractionPlanner plans={plans} />
  </div>;
}
