import { mdxSlugs, readMdx, type MdxFolder } from "./mdxFiles.ts";
import readTime from "reading-time";
import type { FrontMatter } from "./types.ts";
import { getTableOfContents } from "./toc.ts";

// Cache the parsed, date-sorted post list per content folder so repeated
// getAllPosts()/getAdjacentPosts() calls during a build don't re-read every MDX
// file (O(N) per call -> O(N^2) across all posts). Production-only: in dev,
// pages re-render per request and we want post edits to show without a
// server restart, so caching is skipped there.
const _allPostsCache = new Map<MdxFolder, FrontMatter[]>();

export default class MDXContent {
  private readonly folder: MdxFolder;

  constructor(folder: MdxFolder) {
    this.folder = folder;
  }

  getSlugs() {
    return mdxSlugs(this.folder);
  }

  /**
   * Null for a slug with no file, so the page answers 404. `dynamicParams = false` covers every
   * unknown slug but one: a request for the literal route pattern, /snippets/[slug], still renders.
   */
  private read(slug: string) {
    if (!this.getSlugs().includes(slug)) return null;
    const { content, data } = readMdx(this.folder, slug);
    if (!data.published) return null;
    const meta: FrontMatter = {
      slug,
      readingTime: readTime(content),
      excerpt: data.excerpt ?? "",
      title: data.title ?? slug,
      date: (data.date ?? new Date()).toString(),
      author: data.author,
      keywords: data.keywords ?? "",
      image: data.image ?? "https://raw.githubusercontent.com/saiemgilani/saiem-blog/main/public/logo/cover.png",
    };
    return { content, meta };
  }

  getFrontMatter(slug: string): FrontMatter | null {
    return this.read(slug)?.meta ?? null;
  }

  getRawSource(slug: string) {
    const post = this.read(slug);
    if (!post) return null;
    return { ...post, tableOfContents: getTableOfContents(post.content) };
  }

  getAllPosts(length?: number) {
    const isProd = process.env.NODE_ENV === "production";
    const cached = isProd ? _allPostsCache.get(this.folder) : undefined;
    const allPosts =
      cached ??
      this.getSlugs()
        .map((slug) => this.getFrontMatter(slug))
        // Drop unpublished posts (getFrontMatter returns null) + narrow the type.
        .filter((post): post is FrontMatter => post !== null)
        .sort((a, b) => {
          if (new Date(a.date) > new Date(b.date)) return -1;
          if (new Date(a.date) < new Date(b.date)) return 1;
          return 0;
        });

    if (isProd && !cached) _allPostsCache.set(this.folder, allPosts);

    return length === undefined ? allPosts : allPosts.slice(0, length);
  }

  /**
   * Adjacent posts for tail navigation. `getAllPosts()` is sorted newest-first,
   * so the *older* (chronologically previous) post sits one slot further down
   * and the *newer* (next) post one slot up. Returns minimal {slug, title}
   * link data (or null at the ends of the list).
   */
  getAdjacentPosts(slug: string) {
    const all = this.getAllPosts();
    const index = all.findIndex((post) => post?.slug === slug);
    if (index === -1) return { prev: null, next: null };
    const toLink = (post: FrontMatter | null | undefined) =>
      post ? { slug: post.slug, title: post.title } : null;
    return {
      prev: toLink(all[index + 1]), // older post
      next: toLink(all[index - 1]), // newer post
    };
  }
}
