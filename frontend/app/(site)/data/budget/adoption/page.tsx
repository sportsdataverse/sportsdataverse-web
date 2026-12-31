import PageHeader from "@components/site/PageHeader";
import { panel, textLink } from "@components/site/PublicDataPage";
import ProjectForecast from "@components/site/ProjectForecast";
import { budgetLink, jobNames, readBudget, type BudgetQuery } from "@lib/jobBudget";
import { planCatalog, verifiedCatalog } from "@lib/planCatalog";

export const metadata = { title: "API adoption forecast" };

export default async function AdoptionPage({ searchParams }: { searchParams: Promise<BudgetQuery> }) {
  const q = await searchParams;
  const schedule = readBudget(q);
  if (!schedule) return <div className="mx-auto max-w-4xl space-y-4 px-4">
    <PageHeader compact title="API adoption forecast">Use a valid monthly schedule with at least one active job.</PageHeader>
    <a className={textLink} href="/data/budget">Reset job budget</a>
  </div>;
  const plans = await planCatalog();
  const back = budgetLink(schedule, plans.find(plan => plan.name === q.plan)?.name);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="API adoption forecast">
      Compare separate requests with one shared refresh for projects that need identical historical data.
      Model one account for up to a year without running requests or changing your plan.
    </PageHeader>
    <section className={panel + " text-sm"}>
      <h2 className="text-xl font-semibold">One project’s monthly schedule</h2>
      {schedule.jobs.map(([rows, runs, days], i) => rows > 0 && <p key={i}>
        {jobNames[i]} · {rows.toLocaleString("en-US")} rows per run × {runs} runs per day × {days} active days
      </p>)}
      <p>{schedule.page} rows per page before plan caps · {schedule.retries}% retries · {schedule.reserve}% reserve on both limits.</p>
      <p>{verifiedCatalog(plans) ? "Using published limits." : "Using fallback limits. Confirm current terms before relying on these estimates."}
        {" "}Check eligibility and permissions before reusing any output. A capacity estimate grants no access.</p>
      <a href={back} className={textLink + " inline-flex min-h-11 items-center"}>Edit monthly schedule</a>
    </section>
    <ProjectForecast key={back} plans={plans} schedule={schedule}/>
  </div>;
}
