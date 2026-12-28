import FirstProject from "@components/site/FirstProject";
import { signupEnabled } from "@lib/accountApi";
import ApiSandbox from "@components/site/ApiSandbox";
import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import ResultTable from "@components/site/ResultTable";
import { dictionary, examples, sampleSource, tutorialSample, tutorialUrl } from "@lib/publicTutorial";
import { TIERS, fmtCalls } from "@lib/tiers";
import { audience } from "@lib/flags";
import { license } from "@lib/publicData";

export const dynamic = "force-dynamic";
export const metadata = { title: "First historical API query" };

export default function TutorialPage() {
  return <PublicDataPage current="tutorial" title="Your first API query"
    intro="Read three 2025 men’s college basketball scores and calculate a home margin. Work from the sample or use one Free API request.">
    <section className={panel}>
      <h2 className="text-xl font-bold">1. Choose the fields</h2>
      <p>The schedule has one record per game. Select the date, both teams and their scores.</p>
      <ResultTable rows={dictionary}/>
      <p className="text-sm">See more <Link className={textLink} href="/data/catalog">field definitions</Link>
        {audience("api_docs").everyone && <> or open the <Link className={textLink} href="/api-docs">API reference</Link></>}.</p>
    </section>
    <section className={panel}>
      <ApiSandbox />
      <h2 className="text-xl font-bold">2. Request three games</h2>
      <p>Set <code>SDV_API_KEY</code> privately in your terminal environment. Choose one example.
        Run JavaScript in a Node.js module. Keep your key out of browser code and shared notebooks.</p>
      {Object.entries(examples).map(([language, code]) => <details key={language} open={language === "curl"} className="border-t pt-3">
        <summary className="cursor-pointer font-semibold">{language}</summary>
        <pre className="mt-3 overflow-auto rounded-md bg-muted p-3 text-sm">{code}</pre>
      </details>)}
      <p className="text-sm">A Free read allows up to {fmtCalls(TIERS.free.maxRows!)} rows.
        The example orders by descending game ID for repeatable paging. Each page uses one call.
        For the next three games set <code>offset=3</code>. Stop when a page contains fewer than three rows.</p>
      <details><summary className="cursor-pointer font-semibold">Next request URL</summary>
        <code className="break-all text-sm">{tutorialUrl(3)}</code></details>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">3. Check the result</h2>
      <p>Find the rows in the response’s <code>data</code> array. The archived example below can differ after corrections.</p>
      <ResultTable rows={tutorialSample}/>
      <p>Home margin is the home score minus the away score. Hampton scored 81 and Stony Brook scored 49,
        so the home margin was +32 points. A negative margin means the visitors won.</p>
      <p className="text-sm">Sample adapted from <a className={textLink} href={sampleSource}>SportsDataverse’s ESPN schedule</a>
        {" "}· <a className={textLink} href={license}>CC BY 4.0</a></p>
    </section>
    <div className={panel}><FirstProject enabled={signupEnabled()}/></div>
  </PublicDataPage>;
}
