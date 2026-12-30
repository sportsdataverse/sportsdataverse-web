import { sqlStart } from "@lib/sqlExamples";
import PageHeader from "@components/site/PageHeader";
import PublicSql from "@components/site/PublicSql";

export const metadata = { title: "Browser SQL Explorer" };

export default async function SqlPage({ searchParams }: {
  searchParams: Promise<{ file?: string | string[]; example?: string | string[] }>;
}) {
  const { file, example } = await searchParams;
  const initial = sqlStart(file, example);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader title="Browser SQL Explorer">Query public NBA seasons with DuckDB.</PageHeader>
    <PublicSql key={JSON.stringify(initial)} initial={initial} />
  </div>;
}
