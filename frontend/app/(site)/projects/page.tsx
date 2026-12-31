import type { Metadata } from "next";
import { connectToDatabase } from "@lib/mongodb";
import pageMeta from "@content/meta";
import { loadPublicProjects } from "@lib/projectDirectory";
import ProjectsClient from "./ProjectsClient";

export const metadata: Metadata = {
  title: pageMeta.projects.title,
  description: pageMeta.projects.description,
  keywords: pageMeta.projects.keywords,
  openGraph: { images: [{ url: pageMeta.projects.image }] },
};

// Mongo-backed, per-request (was getServerSideProps).
export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const projects = await loadPublicProjects(connectToDatabase);
  return <ProjectsClient projects={projects ?? []} error={projects === null} />;
}
