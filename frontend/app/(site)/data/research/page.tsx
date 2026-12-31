import StudyBrief from "@components/site/StudyBrief";
import PageHeader from "@components/site/PageHeader";
import ResearchChecklist from "@components/site/ResearchChecklist";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { researchPlan, topics, type ResearchSearch } from "@lib/researchPlan";
import { sqlTeams } from "@lib/sqlTeams";

export const metadata = { title: "NBA research planner" };
const select = control + " min-w-0 min-h-11 max-sm:text-base";

export default async function ResearchPage({searchParams}: {searchParams: Promise<ResearchSearch>}) {
  const plan = researchPlan(await searchParams);
  return <div className="mx-auto max-w-4xl space-y-6 px-4 pb-20">
    <PageHeader compact title="NBA research planner">Choose a question, check the source files and keep a record of your findings.</PageHeader>
    <form className="grid items-end gap-3 sm:grid-cols-2" action="/data/research" key={plan?.path ?? "invalid"}>
      <label className="grid min-w-0 gap-1">Study
        <select className={select} name="topic" defaultValue={plan?.topic}>
          {topics.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Team
        <select className={select} name="team" defaultValue={plan?.team ?? "BOS"}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Season ending
        <select className={select} name="season" defaultValue={plan?.season}>
          <option>2025</option><option>2026</option><option>2024</option>
        </select>
      </label>
      <button className={buttonVariants({className:"min-h-11"})}>Start checklist</button>
      <p className="text-sm sm:col-span-2">Save before starting another checklist or leaving this page.
        Roster studies compare the two published seasons, 2025 and 2026, starting with your selection.</p>
    </form>
    {!plan ? <p role="alert">Choose a listed study, season and team. The 2024 roster is unavailable.</p> : <>
      <ResearchChecklist key={plan.path} plan={plan}/>
    <StudyBrief key={plan.path + 'brief'} plan={plan} />
      <section className={panel + " text-sm"}>
        <h2 className="text-lg font-semibold">Source files</h2>
        {plan.sources.map(s => <p key={s.file}>
          <a className={textLink + " break-all"} href={s.url}>{s.file}</a>
          <code className="mt-2 block break-all">SHA-256 {s.sha256}</code>
        </p>)}
        <p className="break-words">{plan.attribution}</p>
      </section>
    </>}
    <div className="flex flex-wrap gap-x-5 text-sm">
      <a className={textLink + " py-3"} href="/data/practice">Practice collecting a dataset</a>
      <a className={textLink + " py-3"} href="/data/guide">Product guide</a>
    </div>
  </div>;
}
