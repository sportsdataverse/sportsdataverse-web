import type { Metadata } from "next";
import MDXContent from "@lib/MDXContent";
import pageMeta from "@content/meta";
import HomeClient from "@components/site/HomeClient";
import { getSiteFacts } from "@lib/siteFacts";
import { warehousePhrase } from "@lib/warehouseFigures";

export const metadata: Metadata = {
  description: pageMeta.home.description,
  keywords: pageMeta.home.keywords,
  openGraph: { images: [{ url: pageMeta.home.image }] },
};

export default async function HomePage() {
  const blogs = new MDXContent("posts").getAllPosts(3);
  return <HomeClient blogs={blogs} warehouse={warehousePhrase(await getSiteFacts())} />;
}
