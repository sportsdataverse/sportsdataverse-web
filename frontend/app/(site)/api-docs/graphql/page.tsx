import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CodeSnippet from "@components/site/CodeSnippet";
import PageHeader from "@components/site/PageHeader";
import { panel, textLink } from "@components/site/PublicDataPage";
import { isFlagOn } from "@lib/flagGate";
import { audience } from "@lib/flags";
import { errors, fields, firstAnswer, firstCode, limits, liveCode, queries, seasonCode } from "@lib/graphqlGuide";

// The GraphQL guide (ACC-2026-0373), behind the `graphql_docs` flag (lib/flags.ts): off, it is a 404.
// No plan names or prices here: those pages have their own flag.
export async function generateMetadata(): Promise<Metadata> {
  if (!(await isFlagOn("graphql_docs"))) return {};
  return {
    title: "GraphQL guide",
    description: "Ask the SportsDataverse Data API for several things in one request: a first query, paging, live updates, limits and errors.",
    ...(audience("graphql_docs").everyone ? {} : { robots: { index: false } }),
  };
}

export const dynamic = "force-dynamic";

const sections = [
  ["when", "When to use it"],
  ["first", "First query"],
  ["fields", "What you can ask for"],
  ["reading", "How to read a query"],
  ["paging", "Paging"],
  ["finder", "Finding games"],
  ["live", "Live updates"],
  ["limits", "Limits and cost"],
  ["errors", "Errors"],
] as const;

type Section = (typeof sections)[number][0];

const mono = "break-words font-mono text-[0.9em]";

function Heading({ id }: { id: Section }) {
  return <h2 className="scroll-mt-24 text-xl font-bold" id={id} tabIndex={-1}>{sections.find(([s]) => s === id)![1]}</h2>;
}

/** One closed panel a language, the first of them open. */
function Examples({ code, what }: { code: Record<string, string>; what: string }) {
  return Object.entries(code).map(([language, text], i) => (
    <details key={language} open={i === 0} className="border-t pt-3">
      <summary className="cursor-pointer py-3 font-medium">{language}</summary>
      <CodeSnippet wrap="off" label={`${what} in ${language}`} format={language} code={text} rows={text.split("\n").length + 2} />
    </details>
  ));
}

function Pairs({ label, head, rows, code = false }: { label: string; head: [string, string]; rows: [string, string][]; code?: boolean }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-auto rounded-md border text-sm">
      <table className="w-full text-left align-top tabular-nums [&_td]:p-2 [&_th]:p-2 [&_thead]:bg-muted">
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(([name, text]) => (
            <tr key={name} className="border-t align-top">
              <th scope="row" className={code ? `${mono} font-normal` : "w-2/5 font-medium"}>{name}</th>
              <td>{text}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function GraphqlGuidePage() {
  if (!(await isFlagOn("graphql_docs"))) notFound();
  const reference = await isFlagOn("api_docs");
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
      <PageHeader title="GraphQL guide">
        Get a game, its box score and its plays in one request, with only the fields you name.
      </PageHeader>
      <nav aria-label="On this page" className="flex flex-wrap gap-x-4 text-sm">
        {sections.map(([id, title]) => <a key={id} className={textLink + " py-3"} href={`#${id}`}>{title}</a>)}
      </nav>

      <section className={panel}>
        <Heading id="when" />
        <p>
          With the REST API, each address returns one kind of thing: a list of games, or one game’s plays. With
          GraphQL there is one address, and you send it a query: a short text that names what you want. The answer is
          JSON in the same shape as the query.
        </p>
        <p>
          Use it when you need several related things at once, or a few fields out of many. Use the{" "}
          {reference ? <Link className={textLink} href="/api-docs">REST API</Link> : "REST API"} for one simple list,
          for whole tables, and for anything not listed below: GraphQL covers college football, the NFL, the NBA, the
          WNBA and men’s and women’s college basketball.
        </p>
        <p>
          It takes the same key as the REST API, but the key needs GraphQL access. A key without it gets a 403 that
          says so. You can see your keys on <Link className={textLink} href="/account">your account page</Link>.
        </p>
      </section>

      <section className={panel}>
        <Heading id="first" />
        <p>
          This asks for the January 2025 college football title game: the score, each team’s total yards and
          turnovers, and the first two plays. Save your key as <code className={mono}>SDV_API_KEY</code> in your
          terminal’s environment first.
        </p>
        <Examples code={firstCode} what="First query" />
        <details open className="border-t pt-3">
          <summary className="cursor-pointer py-3 font-medium">The answer</summary>
          <CodeSnippet wrap="off" label="Answer to the first query" format="JSON" code={firstAnswer} rows={firstAnswer.split("\n").length + 2} />
        </details>
        <p>
          What you asked for is under <code className={mono}>data</code>. <code className={mono}>extensions.cost</code>{" "}
          says how many rows the query could have read and how many calls it used.
        </p>
      </section>

      <section className={panel}>
        <Heading id="fields" />
        <p>
          These are the football names. For basketball, put <code className={mono}>basketball</code> in front:{" "}
          <code className={mono}>basketballGame</code>, <code className={mono}>basketballPlayerSeasons</code>.
        </p>
        <Pairs code label="What you can ask for" head={["Name", "What it returns"]} rows={fields} />
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Every one takes a <code className={mono}>league</code>: <code className={mono}>CFB</code> or{" "}
            <code className={mono}>NFL</code>, or <code className={mono}>NBA</code>, <code className={mono}>WNBA</code>,{" "}
            <code className={mono}>MBB</code> or <code className={mono}>WBB</code> for basketball.
          </li>
          <li>Ids are ESPN’s.</li>
          <li>A football season is the year it starts. An NBA or college basketball season is the year it ends: 2024-25 is 2025. A WNBA season is its calendar year.</li>
          <li>Rates are fractions: 0.45 is 45%.</li>
          <li>A field that one league doesn’t have comes back null. Filtering or sorting on it is an error.</li>
        </ul>
        <p>
          For the full list of fields, point a GraphQL client such as Postman or Insomnia at the address, with your key
          in the <code className={mono}>Authorization</code> header. It reads the list from the API and suggests names
          as you type.
        </p>
      </section>

      <section className={panel}>
        <Heading id="reading" />
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Round brackets say which rows: <code className={mono}>season: {"{ eq: 2024 }"}</code> is the 2024 season.
            Besides <code className={mono}>eq</code> there are <code className={mono}>gte</code> (at least),{" "}
            <code className={mono}>lte</code> (at most) and <code className={mono}>in</code> (any of a list).
          </li>
          <li>Curly brackets say which fields to send back.</li>
          <li>
            A list’s rows are under <code className={mono}>nodes</code>. <code className={mono}>orderBy</code> takes a
            field’s name in capitals with <code className={mono}>_ASC</code> or <code className={mono}>_DESC</code>{" "}
            after it, such as <code className={mono}>START_DATE_ASC</code>.
          </li>
          <li>
            A name that starts with <code className={mono}>$</code> is filled in from{" "}
            <code className={mono}>variables</code>, sent beside the query, so the query stays the same from call to call.
          </li>
        </ul>
      </section>

      <section className={panel}>
        <Heading id="paging" />
        <p>
          A list comes back in pages. <code className={mono}>first</code> sets the page size. Each page ends with a
          marker, <code className={mono}>endCursor</code>: send it as <code className={mono}>after</code> to get the
          next page, and stop when <code className={mono}>hasNextPage</code> is false. Keep the league, filter and
          order the same from page to page.
        </p>
        <p>These get every finished college football game of 2024. They use <code className={mono}>ask</code> from the first query’s example.</p>
        <Examples code={seasonCode} what="Every page of a season" />
      </section>

      <section className={panel}>
        <Heading id="finder" />
        <p>
          <code className={mono}>gameFinder</code> searches box scores for a stat line, in all six leagues. This finds
          every 40-point game in women’s college basketball since the 2019-20 season. <code className={mono}>count</code>{" "}
          is how many there are, and <code className={mono}>leaders</code> is who has the most.
        </p>
        <CodeSnippet wrap="off" label="Game finder query" format="query" code={queries.finder} rows={queries.finder.split("\n").length + 2} />
        <p>
          It has no pages, so narrow the search to see more. Add <code className={mono}>unit: TEAM</code> or{" "}
          <code className={mono}>unit: COACH</code> to search team games or a head coach’s.
        </p>
      </section>

      <section className={panel}>
        <Heading id="live" />
        <p>
          A subscription keeps the connection open and sends each change to a football game as it happens, until the
          game ends. The first message has every play so far. Later ones have only what changed. Replace{" "}
          <code className={mono}>GAME_ID</code> with a college football or NFL game in progress, and{" "}
          <code className={mono}>NFL</code> with <code className={mono}>CFB</code> for a college game.
        </p>
        <Examples code={liveCode} what="Live updates" />
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Save the Node.js example as <code className={mono}>live.mjs</code> and run{" "}
            <code className={mono}>npm install graphql graphql-sse</code> first. It reconnects by itself if the
            connection drops. If there are no live updates for the game, it tries for about half a minute, then stops
            with a 404.
          </li>
          <li>When <code className={mono}>reset</code> is true, throw away the plays you hold and keep the ones in that message.</li>
          <li>
            To pick up where you stopped, send the last play’s <code className={mono}>playId</code> as{" "}
            <code className={mono}>sincePlay</code>, and the last <code className={mono}>state.revision</code> as{" "}
            <code className={mono}>sinceRevision</code>.
          </li>
          <li>
            WebSockets work too, with the <code className={mono}>graphql-ws</code> library at{" "}
            <code className={mono}>wss://data.sportsdataverse.org/v1/graphql</code>. Put the key in{" "}
            <code className={mono}>connectionParams</code> as <code className={mono}>Authorization</code>.
          </li>
          <li>Keep your key on your server. Anyone can read a key that is in a web page.</li>
        </ul>
      </section>

      <section className={panel}>
        <Heading id="limits" />
        <p>
          A query costs one call for each 1,000 rows it could read, rounded up, so the smallest costs one. The API works that out from{" "}
          <code className={mono}>first</code> before it runs anything, so ask for the page size you need. Asking for{" "}
          <code className={mono}>totalCount</code> counts as 1,000 rows, and so does a{" "}
          <code className={mono}>gameFinder</code>, <code className={mono}>playerGames</code> or{" "}
          <code className={mono}>basketballPlayerGames</code> search, on top of the rows it returns: those searches
          cost at least two calls. Live updates cost one call to open and one for
          every 10 minutes they stay open.
        </p>
        <Pairs label="Limits" head={["Limit", "Value"]} rows={limits} />
        <p>If a query is over a limit, the error says what the limit is on your key.</p>
      </section>

      <section className={panel}>
        <Heading id="errors" />
        <p>
          The message is in <code className={mono}>errors</code> or <code className={mono}>detail</code>. A refused query
          (400) costs one call. Server errors (500 and up) and 429s are free.
        </p>
        <Pairs label="Errors" head={["Status", "What it means"]} rows={errors} />
      </section>
    </div>
  );
}
