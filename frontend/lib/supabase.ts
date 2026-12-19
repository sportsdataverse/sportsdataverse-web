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

/** An empty result is a missing row. Transport and database errors are not. */
export async function getViewBySlug(slug: string) {
  const { data, error } = await supabase.from("views").select("views").eq("slug", slug);
  if (error || !data) throw new Error("View count unavailable");
  return data[0];
}

export async function getAllViews() {
  const [total, posts] = await Promise.all([
    supabase.rpc("views_sum"),
    supabase.from("views").select("slug,views"),
  ]);
  if (total.error || posts.error) throw new Error("View counts unavailable");
  return { totalViews: total.data, posts: posts.data };
}
