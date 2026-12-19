import type { FrontMatter } from "@lib/types";
import { useMemo, useSyncExternalStore } from "react";

const KEY = "blogs";
const CHANGE = "blog-bookmarks-changed";

function subscribe(refresh: () => void) {
  // The browser only sends storage events to other tabs.
  window.addEventListener("storage", refresh);
  window.addEventListener(CHANGE, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(CHANGE, refresh);
  };
}

function snapshot() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): FrontMatter[] {
  if (!raw) return [];
  try {
    const posts: unknown = JSON.parse(raw);
    if (!Array.isArray(posts)) return [];
    const saved = new Map<string, FrontMatter>();
    for (const post of posts) {
      // Ignore partial and duplicate entries left by older clients.
      if (typeof post?.slug !== "string" || saved.has(post.slug)) continue;
      if (typeof post.title !== "string" || typeof post.image !== "string" ||
          typeof post.date !== "string" || typeof post.readingTime?.text !== "string") continue;
      saved.set(post.slug, post);
    }
    return [...saved.values()];
  } catch {
    return [];
  }
}

function save(posts: FrontMatter[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(posts));
  } catch {
    return; // Storage disabled or full. Keep showing the last saved state.
  }
  window.dispatchEvent(new Event(CHANGE));
}

export default function useBookmarkBlogs() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const bookmarkedBlogs = useMemo(() => parse(raw), [raw]);
  const without = (slug: string) => parse(snapshot()).filter((post) => post.slug !== slug);
  return {
    bookmarkedBlogs,
    addToBookmark: (post: FrontMatter) => save([post, ...without(post.slug)]),
    removeFromBookmark: (slug: string) => save(without(slug)),
    isAlreadyBookmarked: (slug: string) => bookmarkedBlogs.some((post) => post.slug === slug),
  };
}
