import ImportSchedule from "@components/site/ImportSchedule";
import PageHeader from "@components/site/PageHeader";
import UsageReplay from "@components/site/UsageReplay";
import WorkloadPlanner from "./WorkloadPlanner";

export const metadata = { title: "API workload planner" };

export default function WorkloadPage() {
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="API workload planner">
      Find overlapping jobs and compare new start times. Your schedule stays in this browser.
      This planner never runs a job or checks account access.
    </PageHeader>
    <ImportSchedule />
    <WorkloadPlanner />
    <UsageReplay />
  </div>;
}
