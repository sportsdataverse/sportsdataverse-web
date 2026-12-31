import ResponseDeck from "@components/site/ResponseDeck";
import PageHeader from "@components/site/PageHeader";
import PagePractice from "@components/site/PagePractice";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "API pagination practice" };

export default function PracticePage() {
  return <div className="mx-auto max-w-3xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Pagination practice">
      Plan a download, recover missed rows and handle a rate limit.
      This exercise runs in your browser with fictional scores. It uses no key or API calls.
    </PageHeader>
    <PagePractice />
    <ResponseDeck />
    <p><a href="/data/budget" className={textLink + " inline-flex min-h-11 items-center"}>Budget recurring API jobs</a></p>
    <a href="/data/tutorial#examples" className={textLink + " inline-flex min-h-11 items-center"}>
      See API request examples
    </a>
  </div>;
}
