import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export type MdxFolder = "posts" | "snippets" | "static_pages";

// Keep each directory literal at the filesystem call. Turbopack otherwise
// traces the whole project for dynamic directory names.
export function mdxSlugs(folder: MdxFolder): string[] {
  const files = folder === "posts"
    ? readdirSync(path.join(process.cwd(), "posts"))
    : folder === "snippets"
      ? readdirSync(path.join(process.cwd(), "snippets"))
      : readdirSync(path.join(process.cwd(), "static_pages"));
  return files.filter((file) => file.endsWith(".mdx")).map((file) => file.slice(0, -4));
}

export function readMdx(folder: MdxFolder, slug: string) {
  if (!slug || /[\\/]/.test(slug)) throw new Error("Expected an MDX filename without a directory");
  const file = slug + ".mdx";
  const source = folder === "posts"
    ? readFileSync(path.join(process.cwd(), "posts", file))
    : folder === "snippets"
      ? readFileSync(path.join(process.cwd(), "snippets", file))
      : readFileSync(path.join(process.cwd(), "static_pages", file));
  return matter(source);
}
