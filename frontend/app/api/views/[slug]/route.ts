import { NextResponse } from "next/server";
import { viewsReply } from "@lib/viewsReply";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";
import { isPublishedSlug } from "@lib/postSlugs";

// Both handlers reject unpublished slugs before touching Supabase.
type Ctx = { params: Promise<{ slug: string }> };

const notAPost = () => NextResponse.json({ message: "No such post." }, { status: 404 });

export async function GET(_req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  if (!isPublishedSlug(slug)) return notAPost();
  // Imported lazily so the module-scope Supabase client in @lib/supabase is
  // only created at request time, never during `next build` page-data collection.
  const { getViewBySlug } = await import("@lib/supabase");
  const data = await getViewBySlug(slug).catch(() => null);
  if (data === null) {
    return NextResponse.json({ message: "View count unavailable." }, { status: 503 });
  }
  if (data === undefined) {
    return NextResponse.json(
      {
        message:
          "Sorry, the slug you're looking for has gone for a coffee break. Please try again later or make a cup of tea while you wait.",
      },
      { status: 404 }
    );
  } else {
    return NextResponse.json(data, { status: 200 });
  }
}

export async function POST(req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  if (!isPublishedSlug(slug)) return notAPost();
  // Imported lazily so the module-scope Supabase client in @lib/supabase is
  // only created at request time, never during `next build` page-data collection.
  const { addView } = await import("@lib/supabase");
  // check if the app in the production and req method is post only then add the view to the database
  if (process.env.NODE_ENV === "production") {
    const limited = await rateLimited(`views:${clientIp(req)}:${slug}`, LIMITS.views);
    if (limited) return limited;
    const status = await addView(slug).catch(() => 500);
    // A successful increment must have an empty response body.
    const reply = viewsReply(status);
    if (!reply.hasBody) return new NextResponse(null, { status: reply.status });
    return NextResponse.json(
      { message: "View could not be recorded." },
      { status: reply.status }
    );
  } else {
    return NextResponse.json(
      {
        message: "In Development, Can't add views",
      },
      { status: 401 }
    );
  }
}
