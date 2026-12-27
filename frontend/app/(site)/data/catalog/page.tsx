import PublicDataPage from "@components/site/PublicDataPage";
import DatasetCatalog from "@components/site/DatasetCatalog";

export const metadata = { title: "Dataset catalog" };

export default function CatalogPage() {
  return <PublicDataPage current="catalog" title="Dataset catalog"
    intro="Search selected basketball releases by team field, season or metric. Explore public samples without signing in.">
    <DatasetCatalog />
  </PublicDataPage>;
}
