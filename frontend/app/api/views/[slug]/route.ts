import { NextResponse } from "next/server";
import { viewsReply } from "@lib/viewsReply";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";
import { isPublishedSlug } from "@lib/postSlugs";

/**
 * This function handles HTTP requests made to a specific route. It takes in a "slug" parameter from the request query.
 *
 * If the request method is GET, it calls the getViewBySlug(slug) function, which retrieves the view count of the specified blog post by its slug value.
 * If the view count is not found, it sends a response with a status code of 404 and a JSON object with a message of "Slug not found"
 * If the view count is found, it sends a response with a status code of 200 and the data in JSON format.
 *
 * If the request method is POST and the app is running in production environment, it calls the addView(slug) function,
 * which adds a view to the specified blog post. It sends a response with the status code and data returned from the addView function.
 *
 * If the request method is POST and the app is running in development environment, it sends a response with a status code of 401 and a JSON object with a message of "In Development, Can't add views"
 *
 * Both methods answer 404 for a slug that is not a published post or snippet, before touching Supabase,
 * so a POST can't create a `views` row for a page that doesn't exist.
 */

type Ctx = { params: Promise<{ slug: string }> };

const notAPost = () => NextResponse.json({ message: "No such post." }, { status: 404 });

export async function GET(_req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  if (!isPublishedSlug(slug)) return notAPost();
  // Imported lazily so the module-scope Supabase client in @lib/supabase is
  // only created at request time, never during `next build` page-data collection.
  const { getViewBySlug } = await import("@lib/supabase");
  const data = await getViewBySlug(slug);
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
    const supabaseResponse = await addView(slug);
    // Supabase answers a successful write with 204, which cannot carry a body
    // (`NextResponse.json` throws), and reports a failed request as status 0.
    const reply = viewsReply(supabaseResponse?.status);
    if (!reply.hasBody) return new NextResponse(null, { status: reply.status });
    return NextResponse.json(
      supabaseResponse ?? { message: "View could not be recorded." },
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
