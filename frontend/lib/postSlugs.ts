import { mdxSlugs, readMdx } from "./mdxFiles.ts";

// Only blog posts and snippets render RegisterView. Keep the MDX compiler
// and the static policy pages out of the view counter's publication rule.
export function publishedSlugs(): Set<string> {
  const slugs = new Set<string>();
  for (const folder of ["posts", "snippets"] as const) {
    for (const slug of mdxSlugs(folder)) {
      if (readMdx(folder, slug).data.published) slugs.add(slug);
    }
  }
  return slugs;
}

// Content is immutable per deployment. Restart the dev server after adding a post.
let published: Set<string> | undefined;
export function isPublishedSlug(slug: string): boolean {
  published ??= publishedSlugs();
  return published.has(slug);
}
