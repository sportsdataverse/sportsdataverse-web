import RequestBuilder from "@components/site/RequestBuilder";
import FirstProject from "@components/site/FirstProject";
import { signupEnabled } from "@lib/accountApi";
import ApiSandbox from "@components/site/ApiSandbox";
import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import TutorialTable from "@components/site/TutorialTable";
import CodeSnippet from "@components/site/CodeSnippet";
import { archivedGames, sampleCsv } from "@lib/tutorialScores";
import { dictionary, examples, sampleSource, tutorialSample, tutorialUrl } from "@lib/publicTutorial";
import CompareSample from "./CompareSample";
import { TIERS, fmtCalls } from "@lib/tiers";
import { audience } from "@lib/flags";
import { license } from "@lib/publicData";

export const dynamic = "force-dynamic";
export const metadata = { title: "First historical API query" };

export default function TutorialPage() {
  return <PublicDataPage current="tutorial" title="Your first API query"
    intro="Explore three 2025 men’s college basketball games. Practice locally or use one Free API request.">
    <nav aria-label="Tutorial steps" className="flex flex-wrap gap-x-4 text-sm">
      <a className={textLink + " py-3"} href="#practice">Practice</a>
      <a className={textLink + " py-3"} href="#examples">Examples</a>
      <a className={textLink + " py-3"} href="#results">Results</a>
    </nav>
    <section className={panel}>
      <h2 className="text-xl font-bold">1. Choose the fields</h2>
      <p>The schedule has one record per game. Select the date, both teams and their scores.</p>
      <TutorialTable stack label="Schedule fields" rows={dictionary}/>
      <p className="text-sm">See more <Link prefetch={false} className={textLink} href="/data/catalog">field definitions</Link>
        {audience("api_docs").everyone && <> or open the <Link prefetch={false} className={textLink} href="/api-docs">API reference</Link></>}.</p>
    </section>
    <section className={panel}>
      <ApiSandbox />
      <Link prefetch={false} className={textLink + " inline-flex min-h-11 items-center text-sm"} href="/data/practice">
        Practice collecting a season within a call budget
      </Link>
      <h2 className="scroll-mt-24 text-xl font-bold" id="examples" tabIndex={-1}>2. Request three games</h2>
      <p>Set <code>SDV_API_KEY</code> privately in your terminal environment. Choose one example.
        Run JavaScript in a Node.js module. Keep your key out of browser code and shared notebooks.</p>
      {Object.entries(examples).map(([language, code]) => <details key={language} open={language === "curl"} className="border-t pt-3">
        <summary className="cursor-pointer py-3 font-medium">{language}</summary>
        <CodeSnippet label={language + " example"} format={language} code={code} rows={code.split("\n").length + 2} />
      </details>)}
      <RequestBuilder />
      <p className="text-sm">A Free read allows up to {fmtCalls(TIERS.free.maxRows!)} rows.
        The example orders by descending game ID for repeatable paging. Each page uses one call.
        For the next three games set <code>offset=3</code>. Stop when a page contains fewer than three rows.</p>
      <details><summary className="cursor-pointer py-3 font-medium">Next request URL</summary>
        <code className="break-all text-sm">{tutorialUrl(3)}</code></details>
    </section>
    <section className={panel}>
      <h2 className="scroll-mt-24 text-xl font-bold" id="results" tabIndex={-1}>3. Check the result</h2>
      <p>Find the rows in the response’s <code>data</code> array. The archived example below can differ after corrections.</p>
      <TutorialTable stack label="Archived games and outcomes" rows={archivedGames}/>
      <p>Home margin is the home score minus the away score. Hampton scored 81 and Stony Brook scored 49,
        so the home margin was +32 points. A negative margin means the visitors won.</p>
      <a href={"data:text/csv;charset=utf-8," + encodeURIComponent(sampleCsv)}
        download="sdv-mbb-2025-sample.csv" className={textLink + " inline-block py-3 text-sm"}>
        Download three archived games (CSV)
      </a>
      <p className="text-sm">Sample adapted from <a className={textLink} href={sampleSource}>SportsDataverse’s ESPN schedule</a>
        {" "}· <a className={textLink} href={license}>CC BY 4.0</a></p>
    </section>
    <CompareSample sample={tutorialSample} />
    <div className={panel}><FirstProject enabled={signupEnabled()} games={archivedGames}/></div>
  </PublicDataPage>;
}
