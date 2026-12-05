import MDXContent from "./MDXContent";
import RSS from "rss";
import { SITE } from "./metadata";

// Item guids keep the apex host the feed has always used. Readers key items by
// guid, so moving them to www would re-deliver every post as new.
const GUID_HOST = "https://sportsdataverse.org";

export default function getRSS(): string {
  const allBlogs = new MDXContent("posts").getAllPosts();

  // Create a new RSS object
  const feed = new RSS({
    title: "SportsDataverse",
    description: `We've been creating packages for sports data and analytics purposes, mostly in Python, R, and Node.js.`,
    site_url: SITE,
    feed_url: `${SITE}/feed.xml`,
    language: "en",
    pubDate: new Date(),
    copyright: `All rights reserved ${new Date().getFullYear()}, SportsDataverse`,
  });

  // Add all blog posts to the RSS feed
  allBlogs?.map((post) => {
    feed.item({
      title: post!.title,
      url: `${SITE}/blog/${post?.slug}`,
      guid: `${GUID_HOST}/blog/${post?.slug}`,
      date: post!.date,
      description: post!.excerpt,
    });
  });

  return feed.xml({ indent: true });
}
