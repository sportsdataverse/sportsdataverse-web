import Link from "next/link";
import PrepareHandoff from "@components/site/PrepareHandoff";
import ImportRecovery from "@components/site/ImportRecovery";
import StudyReplay from "@components/site/StudyReplay";
import ToolDirectory from "@components/site/ToolDirectory";
import PublicDataPage from "@components/site/PublicDataPage";
import { readKit } from "@lib/toolDirectory";

export const metadata = { title: "Data tools" };

export default async function ToolsPage({ searchParams }: {
  searchParams: Promise<{ kit?: string | string[] }>;
}) {
  const kit = readKit((await searchParams).kit);
  return <PublicDataPage current="tools" title="Find a data tool"
    intro="Choose a task or build a list of tools to revisit. Start with a season archive, practice data or your own CSV.">
    <ToolDirectory key={kit?.join(",") ?? "invalid"} initial={kit} />
    <StudyReplay />
    <PrepareHandoff />
    <Link prefetch={false} className="inline-block py-3 font-medium underline" href="/data/tools/sharing">Practice sharing a project and moving a seat</Link>
    <ImportRecovery />
  </PublicDataPage>;
}
