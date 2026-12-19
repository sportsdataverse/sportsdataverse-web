import { createClient } from "@supabase/supabase-js";

// A Supabase client object for making requests to a Supabase server.
export const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_KEY!
);

/** One transaction handles first and concurrent views. Never retry a write here. */
export async function addView(slug: string) {
  const { error } = await supabase.rpc("increment_view", { post_slug: slug });
  return error ? 500 : 204;
}

/**
 * This function is used to retrieve the view count of a specified blog post by its slug value.
 * It queries the database and selects the "views" field for the record with a matching "slug" value.
 */
export async function getViewBySlug(slug: string) {
  try {
    const { data } = await supabase
      .from("views")
      .select("views")
      .eq("slug", slug);
    // `data` is null when the request fails (e.g. Supabase unreachable / RLS),
    // and `[]` when the slug has no row yet. Use optional chaining so neither
    // case throws "Cannot read properties of null (reading '0')".
    return data?.[0];
  } catch (error) {
    console.error(error);
  }
}

/**
 *
 * This function is used to retrieve all the views count and all the blog post in the database.
 * It first retrieves the total views count using a predefined function "views_sum" in supabase.
 * Then it retrieves all the records from "views" table.
 */
export async function getAllViews() {
  try {
    // views_sum is defined in supabase
    const { data: totalViews } = await supabase.rpc("views_sum");
    const { data: posts } = await supabase.from("views").select("*");

    return {
      totalViews,
      posts,
    };
  } catch (error) {
    console.error(error);
  }
}

