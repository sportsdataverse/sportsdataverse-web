"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { assets, fields, previewLimit, previewSql } from "@lib/publicSql";
import dynamic from "next/dynamic";
import { releaseLinks } from "@lib/qualityView";
import { sqlExampleLink, sqlExamples, sqlStart, type SqlExample } from "@lib/sqlExamples";
import { lessonLink, recipes } from "@lib/sqlRecipes";
import { compareRows, measures, sampleNote, sqlTeams, teamExample, teamGames, type TeamExample } from "@lib/sqlTeams";
import type { runPublicSql } from "@lib/runPublicSql";
import { compareExample, template } from "@lib/sqlTemplate";

const SqlResults = dynamic(() => import("./SqlResults"), {
  loading: () => <p role="status">Preparing results…</p>,
});

const selectStyle = "min-h-11 min-w-0 cursor-pointer rounded-md border bg-background p-2 text-base disabled:cursor-default sm:text-sm";

function TeamComparison({ pair, file, busy, edited, choose }: {
  pair: TeamExample["pair"]; file: string; busy: boolean; edited: boolean;
  choose: (preset: TeamExample | null) => void;
}) {
  const { team, opponent, measure } = pair;
  function selector(label: string, current: typeof team, other: typeof team, change: (code: string) => void) {
    return <div className="min-w-0">
      <label className="grid gap-1">{label}
        <select className={selectStyle} value={current.code} onChange={e => change(e.target.value)}>
          {sqlTeams.map(t => <option key={t.code} value={t.code} disabled={t.code === other.code}>{t.name}</option>)}
        </select>
      </label>
      <a className={"inline-flex min-h-11 items-center underline" + (edited ? " invisible" : "")}
        href={teamGames(file, current.name)}>{current.code} games · {file.slice(0, 4)}</a>
    </div>;
  }
  // Keep the controls mounted to avoid shifting the editor while typing.
  return <fieldset disabled={busy || edited} className="grid min-w-0 gap-3 sm:grid-cols-3">
    <legend className="mb-2 font-semibold">{edited ? "Reset example to change teams" : "Compare two teams"}</legend>
    {selector("First team", team, opponent, code => choose(teamExample(measure.id, code, opponent.code)))}
    {selector("Second team", opponent, team, code => choose(teamExample(measure.id, team.code, code)))}
    <label className="grid content-start gap-1">Measure
      <select className={selectStyle} value={measure.id} onChange={e => choose(teamExample(e.target.value, team.code, opponent.code))}>
        {measures.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </label>
  </fieldset>;
}

export default function PublicSql({ advanced = false, initial = sqlStart() }: {
  advanced?: boolean; initial?: ReturnType<typeof sqlStart>;
}) {
  const [sample, setSample] = useState<SqlExample>(advanced ? { ...initial.example, sql: compareExample } : initial.example);
  const [sql, setSql] = useState(sample.sql);
  const [comparison, compare] = useState("2024.csv");
  const [file, select] = useState(initial.file);
  const [busy, run] = useState(false);
  const [error, report] = useState(initial.invalid ? "Unknown file, example or team pair. Showing the default example instead." : "");
  const [result, show] = useState<Awaited<ReturnType<typeof runPublicSql>> | null>(null);
  const asset = assets.find(a => a.file === file)!;
  const draft = advanced ? template.safeParse({version: 1, sql, file, comparison}) : null;
  const links = releaseLinks({ slug: "nba-team-stats", year: Number(file.slice(0, 4)) });
  const share = sqlExampleLink(file, sql, sample);
  const pair = !advanced && sample.sql === sql ? sample.pair : undefined;
  const note = sampleNote(file, pair?.team.code ?? "", pair?.opponent.code ?? "");
  const recipe = advanced ? undefined : recipes.find(r => r.sql === sql);
  const sameSeason = advanced && file.slice(0, 4) === comparison.slice(0, 4);

  function clearResult() {
    show(null);
    report("");
  }

  function edit(text: string) {
    setSql(text);
    clearResult();
  }

  function choose(preset: SqlExample | null | undefined) {
    if (!preset) return;
    setSample(preset);
    edit(preset.sql);
  }

  async function execute() {
    clearResult();
    try { previewSql(sql); } catch (e) { report((e as Error).message); return; }
    run(true);
    try {
      const { runPublicSql } = await import("@lib/runPublicSql");
      show(await runPublicSql(sql, file, advanced ? comparison : undefined));
    } catch {
      report("Could not run this query. Check the columns, switch to CSV or retry the release download.");
    } finally { run(false); }
  }

  return <section className="space-y-4 text-sm">
    <p>Run one SELECT in DuckDB on this device. Public release downloads use no API calls or account credentials.
      The result and CSV include up to {previewLimit} rows.</p>
    <div className="flex flex-wrap items-center gap-3">
      <label>NBA team season stats <select className="min-h-11 rounded-md border bg-background p-2"
        value={file} disabled={busy} onChange={e => { select(e.target.value); clearResult(); }}>
        {assets.map(asset => <option key={asset.file}>{asset.file}</option>)}
      </select></label>
      <a href={asset.url} className="underline">Source file · ESPN via SportsDataverse</a>
      <a href={links.catalog} className="underline">Season catalog</a>
      {file.endsWith(".csv") && <a href={links.path} className="underline">Verify CSV</a>}
    </div>
    <p>One row per team and statistic. Use <code>stats</code> with <code>{fields}</code>.
      Filter to one stat such as <code>totalRebounds</code> or <code>gamesPlayed</code> before adding values.</p>
    {advanced && <div className="space-y-3 rounded-lg border p-3">
      <label>Join a second season as <code>comparison</code>{" "}
        <select className="rounded-md border bg-background p-2" value={comparison} disabled={busy}
          onChange={e => { compare(e.target.value); clearResult(); }}>
          {assets.map(asset => <option key={asset.file}>{asset.file}</option>)}
        </select>
      </label>
      {sameSeason && <p role="alert">Select a different comparison year to run this query.</p>}
      <p>Choose two different years. Save the SQL and both release names as a local template. Review any imported SQL before running it.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={busy || !draft?.success} onClick={() => {
          if (!draft?.success) return;
          const a = document.createElement("a");
          a.download = "sdv-sql-template.json";
          a.href = URL.createObjectURL(new Blob([JSON.stringify(draft.data, null, 2)], {type: "application/json"}));
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}>Save SQL template</Button>
        <label>Open template <input type="file" accept=".json" disabled={busy} onChange={async e => {
          const source = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!source) return;
          run(true);
          try {
            if (source.size > 16000) throw new Error();
            const saved = template.parse(JSON.parse(await source.text()));
            setSql(saved.sql); select(saved.file); compare(saved.comparison); clearResult();
          } catch { report("Choose a valid SQL template with two different published seasons."); }
          finally { run(false); }
        }}/></label>
      </div>
    </div>}
    <h2 className="font-headline text-xl font-bold">Query editor</h2>
    {!advanced && <div className="flex flex-wrap items-center gap-3">
      <label>Example query{" "}
        <select className={selectStyle} disabled={busy}
          value={pair ? "compare" : sqlExamples.find(p => p.sql === sql)?.id ?? ""}
          onChange={e => choose(e.target.value === "compare"
            ? (sample.pair ? sample : teamExample("rebounds", "BOS", "MIA"))
            : sqlExamples.find(p => p.id === e.target.value))}>
          <option value="" disabled>Custom query</option>
          <option value="compare">Compare two teams</option>
          {sqlExamples.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      {share ? <a className="py-2 underline" href={share}>Link to this example</a>
        : <span>Custom SQL stays on this device.</span>}
      <a className="inline-flex min-h-11 items-center underline"
        href={recipe ? lessonLink(file, recipe) : "/data/recipes?" + new URLSearchParams({ file })}>
        {recipe ? "Explain this recipe" : "Browse SQL recipes"}
      </a>
    </div>}
    {!advanced && sample.pair && <TeamComparison pair={sample.pair} file={file}
      busy={busy} edited={!pair} choose={choose} />}
    <label className="grid gap-2">SQL
      <textarea value={sql} maxLength={2000} disabled={busy} spellCheck={false} rows={7}
        className="w-full rounded-md border bg-muted p-4 font-mono text-base sm:text-sm"
        onChange={e => edit(e.target.value)} />
    </label>
    <div className="flex flex-wrap gap-2 [&>button]:min-h-11">
      <Button disabled={busy || sameSeason} onClick={execute}>{busy ? "Running…" : "Run locally"}</Button>
      <Button variant="outline" disabled={busy} onClick={() => edit(sample.sql)}>Reset example</Button>
    </div>
    {!advanced && note && <p className="border-l-2 border-primary pl-3" role="note">{note}</p>}
    {error && <p role="alert">{error}</p>}
    {result && pair && <p role="status" className="font-semibold tabular-nums">{compareRows(pair, result.rows)}</p>}
    {result && <SqlResults {...result} file={file} recipe={recipe} comparison={advanced ? comparison : undefined} />}
  </section>;
}
