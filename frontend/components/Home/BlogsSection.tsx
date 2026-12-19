import Link from "next/link";
import Blog from "../Blog";
import { FrontMatter } from "@lib/types";

export default function BlogsSection({ blogs }: { blogs: FrontMatter[] }) {
  return (
    <section className="mx-5 mb-5">
      <h2 className="my-2 w-full text-left font-inter text-3xl font-bold">Recent Posts</h2>

      <div className="grid grid-cols-1 gap-4 mx-auto">
        {blogs.map((blog) => <Blog key={blog.slug} blog={blog} />)}

        <Link
          href="/blog"
          className="flex items-center justify-center gap-1 font-medium transition border-transparent font-inter active:scale-95 active:border-foreground w-fit group md:ml-7"
        >
          Read all posts
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            className="w-6 h-6 ml-1 transition group-hover:translate-x-2"
          >
            <path
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M17.5 12h-15m11.667-4l3.333 4-3.333-4zm3.333 4l-3.333 4 3.333-4z"
            ></path>
          </svg>
        </Link>
      </div>
    </section>
  );
}
