import Link from "next/link";
import { textLink } from "@components/site/PublicDataPage";
import { sqlStart } from "@lib/sqlExamples";
import PageHeader from "@components/site/PageHeader";
import PublicSql from "@components/site/PublicSql";

export const metadata = { title: "Browser SQL Explorer" };

export default async function SqlPage({ searchParams }: {
  searchParams: Promise<Partial<Record<"file" | "example" | "team" | "opponent", string | string[]>>>;
}) {
  const { file, example, team, opponent } = await searchParams;
  const initial = sqlStart(file, example, team, opponent);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader title="Browser SQL Explorer">Compare two NBA teams or query public season files with DuckDB.</PageHeader>
    <PublicSql key={JSON.stringify(initial)} initial={initial} />
    <p>Have your own file? <Link prefetch={false} className={textLink} href="/data/summarize">Group and summarize a local CSV</Link></p>
  </div>;
}
