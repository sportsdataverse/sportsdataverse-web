import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import matter from "gray-matter";

// The folders whose pages render <RegisterView> (blog and snippets).
const FOLDERS = ["posts", "snippets"];

const cache = new Map<string, Set<string>>();

/**
 * Slugs of the published posts and snippets: the only slugs the views API counts.
 * Same slug rule as MDXContent (filename minus `.mdx`, frontmatter `published`), without
 * pulling the MDX compiler into the API route. Deployed content never changes, so
 * the set is read once per server instance (in `next dev`, restart to pick up a new post). The folders are traced into the
 * route bundle by `outputFileTracingIncludes` in next.config.ts.
 */
export function publishedSlugs(root: string = process.cwd()): Set<string> {
  const hit = cache.get(root);
  if (hit) return hit;
  const slugs = new Set<string>();
  for (const folder of FOLDERS) {
    const dir = path.join(root, folder);
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".mdx")) continue;
      if (matter(readFileSync(path.join(dir, file))).data.published) {
        slugs.add(file.slice(0, -".mdx".length));
      }
    }
  }
  cache.set(root, slugs);
  return slugs;
}

export function isPublishedSlug(slug: string, root?: string): boolean {
  return publishedSlugs(root).has(slug);
}
