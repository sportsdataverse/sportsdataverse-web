import CodeSnippet from "@components/site/CodeSnippet";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { assets } from "@lib/publicSql";
import { lesson, type LessonSearch } from "@lib/recipeGuide";
import { recipes } from "@lib/sqlRecipes";

export const metadata = { title: "NBA SQL recipes" };
const action = textLink + " inline-flex min-h-11 items-center";
const primary = buttonVariants({ className: "min-h-11 cursor-pointer" });
const select = control + " min-h-11 min-w-0 cursor-pointer max-sm:text-base";
const links = "flex flex-wrap items-center gap-x-5 text-sm";

export default async function RecipesPage({ searchParams }: { searchParams: Promise<LessonSearch> }) {
  const guide = lesson(await searchParams);
  return <div className="mx-auto max-w-3xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA SQL recipes">
      Learn a statistic, run the query in your browser and check the answer against a public release.
    </PageHeader>
    {guide ? <>
      <form method="get" action="/data/recipes#lesson" key={guide.path}
        className="grid items-end gap-3 text-sm font-medium sm:grid-cols-[1fr_10rem_auto]">
        <label className="grid min-w-0 gap-1">Recipe
          <select className={select} name="example" defaultValue={guide.recipe.id}>
            {recipes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Season file
          <select className={select} name="file" defaultValue={guide.asset.file}>
            {assets.map(a => <option key={a.file}>{a.file}</option>)}
          </select>
        </label>
        <button type="submit" className={primary}>Load recipe</button>
      </form>
      <Lesson guide={guide} />
    </> : <p role="alert">Unknown recipe or file. <a className={action} href="/data/recipes">Reset to the example</a></p>}
  </div>;
}

function Lesson({ guide }: { guide: NonNullable<ReturnType<typeof lesson>> }) {
  const { asset, recipe, question, explanation, note, path, editor, rows, name, download, worksheet } = guide;
  return <section className={panel + " scroll-mt-24"} tabIndex={-1} id="lesson" aria-labelledby="recipe-heading">
    <h2 className="text-xl font-bold" id="recipe-heading">{recipe.name} · {asset.file}</h2>
    <p className="font-semibold">{question}</p>
    <p>{explanation}</p>
    {note && <p className="border-l-2 border-primary pl-3 text-sm" role="note">{note}</p>}
    <div className={links}>
      <a className={primary} href={editor}>Open in SQL Explorer</a>
      <a className={action} href={path}>Link to this recipe</a>
    </div>
    <p className="text-sm">Choose Run locally in the editor to check all 30 rows. Edits switch off the answer check.
      {recipe.id !== "games" && " The joins match stats by team code. NULLIF leaves a rate blank if its denominator is zero."}</p>
    <CodeSnippet label="Recipe query" format="SQL" code={recipe.sql} rows={Math.min(10, recipe.sql.split("\n").length + 1)} />
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Check the expected result</summary>
      <div className="space-y-3">
        <p className="text-sm">First five of {rows.length} teams · {recipe.id === "games" ?
          "Fewest games first." : "Highest values first, rounded to two decimals."} Team code breaks ties.</p>
        <SquareSeries rows={rows.slice(0, 5)} label="team" metric={recipe.column} />
        <a className={action + " text-sm"} download href={download}>Download answers (CSV)</a>
      </div>
    </details>
    <div className={links + " border-t pt-2"}>
      <a className={action} download={name + ".sql"} href={"data:text/plain;charset=utf-8," + encodeURIComponent(recipe.sql)}>Save SQL</a>
      <a className={action} download={name + ".md"} href={"data:text/markdown;charset=utf-8," + encodeURIComponent(worksheet)}>Save worksheet (Markdown)</a>
      <a className={action} href={asset.url}>Source file</a>
    </div>
    <p className="text-sm">Derived from ESPN via SportsDataverse · <a className={textLink} href={license}>CC BY 4.0</a></p>
    <p className="text-sm">Source SHA-256 <code className="block break-all">{asset.digest}</code></p>
  </section>;
}
