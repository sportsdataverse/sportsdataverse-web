import StaticPicture from "@components/StaticPicture";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import BlogsSection from "@components/Home/BlogsSection";
import { homeProfileImage } from "@utils/utils";
import { Button } from "@components/ui/button";
import type { FrontMatter } from "@lib/types";

const LANGS = [
  { label: "R", note: "cfbfastR · hoopR · wehoop · fastRhockey" },
  { label: "PY", note: "sportsdataverse-py · loaders · models" },
  { label: "JS", note: "sportsdataverse.js · web tooling" },
];

export default function HomeContent({
  blogs,
  warehouse,
}: {
  blogs: FrontMatter[];
  /** "48.7M+ rows across 10 leagues" (lib/siteFacts), or null when the figures did not load. */
  warehouse: string | null;
}) {
  return (
    <div className="relative mx-auto max-w-6xl px-4">
      <section
        className="grid items-center gap-10 py-16 md:grid-cols-[1.4fr_1fr] md:py-24"
      >
        <div className="flex flex-col gap-6">
          <h1
            className="font-headline text-6xl font-bold uppercase leading-[0.95] tracking-tight sm:text-7xl lg:text-8xl"
          >
            Every play.
            <br />
            Every league.
            <br />
            <span className="relative inline-block">
              Open.
              <span className="absolute -bottom-1 left-0 h-1.5 w-full bg-score" />
            </span>
          </h1>
          <p
            className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
          >
            Play-by-play, box scores, betting lines, and win-probability models
            for college football, basketball, and beyond — shipped as free
            packages in R, Python, and Node.js, backed by an open data
            warehouse{warehouse ? ` of ${warehouse}` : ""}.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="gap-2">
              <Link href="/packages">
                Explore the packages <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="gap-1 text-muted-foreground hover:text-foreground">
              <Link href="/about">Who we are</Link>
            </Button>
          </div>
          <div
            className="mt-2 grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {LANGS.map((l) => (
              <div
                key={l.label}
                className="rounded-md border border-border bg-card px-3 py-2"
              >
                <span className="font-headline text-lg font-bold text-primary">
                  {l.label}
                </span>
                <p className="mt-0.5 font-mono text-[11px] leading-4 text-muted-foreground">
                  {l.note}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden justify-center md:flex">
          <div className="flex size-64 items-center justify-center rounded-full border border-border bg-card p-6 shadow-sm lg:size-72">
            <StaticPicture
              src={homeProfileImage}
              className="rounded-full"
              width={933}
              height={933}
              alt="SportsDataverse logo"
              quality={75}
              sizes="(min-width: 1024px) 238px, 206px"
            />
          </div>
        </div>
      </section>

      <BlogsSection blogs={blogs} />
    </div>
  );
}
