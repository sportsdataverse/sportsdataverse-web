import { createClient } from "@supabase/supabase-js";

// A Supabase client object for making requests to a Supabase server.
export const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_KEY!
);

/** Longest a view-count call may wait: without it, a database that never answers holds the
 *  request open until the platform kills the function. Every query passes this signal. */
const VIEWS_TIMEOUT_MS = 3000;
const deadline = () => AbortSignal.timeout(VIEWS_TIMEOUT_MS);

/** One transaction handles first and concurrent views. Never retry a write here. */
export async function addView(slug: string) {
  const { error } = await supabase.rpc("increment_view", { post_slug: slug }).abortSignal(deadline());
  return error ? 500 : 204;
}

/** An empty result is a missing row. Transport and database errors are not. */
export async function getViewBySlug(slug: string) {
  const { data, error } = await supabase.from("views").select("views").eq("slug", slug).abortSignal(deadline());
  if (error || !data) throw new Error("View count unavailable");
  return data[0];
}

export async function getAllViews() {
  const [total, posts] = await Promise.all([
    supabase.rpc("views_sum").abortSignal(deadline()),
    supabase.from("views").select("slug,views").abortSignal(deadline()),
  ]);
  if (total.error || posts.error) throw new Error("View counts unavailable");
  return { totalViews: total.data, posts: posts.data };
}
