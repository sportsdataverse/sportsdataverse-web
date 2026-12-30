import PageHeader from "@components/site/PageHeader";
import FieldDirectory from "@components/site/FieldDirectory";
import { directorySelection, type DirectoryParams } from "@lib/fieldDirectory";
import { textLink } from "@components/site/PublicDataPage";
import { archive, license } from "@lib/publicData";

export const metadata = { title: "Public field dictionary" };

export default async function FieldsPage({ searchParams }: { searchParams: Promise<DirectoryParams> }) {
  const initial = directorySelection(await searchParams);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Field dictionary">
      Find basketball fields, check examples and compare how public datasets organize their rows.
    </PageHeader>
    {initial ? <FieldDirectory key={JSON.stringify(initial)} initial={initial}/> :
      <p role="alert">That field view is unavailable. <a className={textLink} href="/data/fields">Reset the dictionary</a></p>}
    <p className="text-sm text-muted-foreground">Only the catalog’s sample fields are listed. Coverage counts use all rows
      in each verified file. A zero is populated. Blanks, missing codes and placeholder player names are excluded.
      Examples come from sample rows. ESPN via <a className={textLink} href={archive}>SportsDataverse</a>
      {" "}· <a className={textLink} href={license}>CC BY 4.0</a>
      {" "}· <a className={textLink} href="/data/catalog">Dataset catalog</a></p>
  </div>;
}
