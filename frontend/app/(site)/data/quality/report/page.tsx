import PageHeader from "@components/site/PageHeader";
import IssueCapture from "@components/site/IssueCapture";
import { textLink } from "@components/site/PublicDataPage";
import { datasets } from "@lib/publicData";

export const metadata = { title: "Prepare a data issue" };

export default async function ReportPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { dataset, season, field, game } = await searchParams;
  const target = datasets.find(d => d.slug === dataset);
  const file = target?.releases.find(r => String(r.year) === season);
  const column = target?.fields.find(f => f === field);
  const record = game && target?.slug === "nba-schedule" && file
    ? (await import("@lib/publicLookup")).records.find(r =>
        r.kind === "Game" && r.season === file.year && r.ref === game)
    : undefined;
  const valid = !(field && game) && (field === undefined || column) && (game === undefined || record);
  return <div className="mx-auto max-w-3xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Prepare a data issue">
      Preview and save a report on this device. Nothing is submitted.
    </PageHeader>
    {valid && target && file ? <>
      <p>{target.league} · {target.title} · {file.year}{record && " · " + record.name}</p>
      <IssueCapture key={[target.slug, file.year, column, record?.ref].join(".")}
        file={{ year: file.year, sha256: file.sha256, url: file.url }} fields={target.fields}
        source={column ? "field" : record ? "game" : "release"}
        defaults={column ? [column] : record ? ["away_score", "home_score"] : []}
        filters={record ? ["game_date=" + record.date, "away_display_name=" + record.teams[0],
          "home_display_name=" + record.teams[1]] : []} />
      <a className={textLink} href="/data/validate">Replay a saved report</a>
    </> : <p>That source is unavailable. <a className={textLink} href="/data/quality">Select a release</a></p>}
  </div>;
}
