import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import { signupEnabled } from "@lib/accountApi";
import { audience } from "@lib/flags";
import { guideExamples } from "@lib/publicGuide";

export const dynamic = "force-dynamic";
export const metadata = { title: "SportsDataverse and Game on Paper" };

export default function GuidePage() {
  const examples = guideExamples(signupEnabled());
  return <PublicDataPage current="guide" title="Which product fits?"
    intro="Game on Paper is for reading game analysis. SportsDataverse gives you data and tools to build your own. Each subscription is separate.">
    <section className="grid gap-5 md:grid-cols-2">
      <article className={panel}>
        <h2 className="text-xl font-bold">Game on Paper</h2>
        <p>Follow a college football game. See how a drive changed win probability or where a team gained expected points.</p>
        <a href="https://gameonpaper.com/cfb" className={textLink}>Open college football games</a>
      </article>
      <article className={panel}>
        <h2 className="text-xl font-bold">SportsDataverse</h2>
        <p>Start with public season files. For repeatable data workflows, consider Developer for scheduled scripts,
          historical queries and season exports.</p>
        <Link className={textLink} href="/data/tutorial">Build your first historical query</Link>
      </article>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose a task</h2>
      <ul className="divide-y">{examples.map(item => <li key={item.name}
        className="grid items-center gap-2 py-4 md:grid-cols-[11rem_1fr_14rem]">
        <strong>{item.name}</strong>
        <span className="text-sm">{item.workflow}</span>
        {item.href ? <Link prefetch={false} className={textLink + " text-sm md:text-right"} href={item.href}>{item.label}</Link> :
          <span className="text-sm text-muted-foreground md:text-right">{item.label}</span>}
      </li>)}</ul>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">What access includes</h2>
      <p><Link href="/data/releases" className={textLink}>Open packages and releases</Link> work without a subscription.
        The Free API option supports small historical reads. Academic offers a larger allowance for eligible researchers.</p>
      <p>Data packs and the AI kit are planned one-time purchases with separate licenses.
        Previews and planned tools are excluded from purchase benefits. A Game on Paper subscription does not include Data API access.</p>
      <p>API plans do not grant redistribution rights. Get separate permission before redistributing API data.
        Public files follow their published licenses.</p>
      {audience("pricing").everyone && <Link className={textLink} href="/pricing">Compare API plans</Link>}
    </section>
  </PublicDataPage>;
}
