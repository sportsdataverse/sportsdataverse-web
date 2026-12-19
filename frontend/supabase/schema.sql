-- ---------------------------------------------------------------------------
-- SportsDataverse web — Supabase schema
-- ---------------------------------------------------------------------------
-- This is the Supabase shape the app (frontend/lib/supabase.ts) expects. Run it
-- once in the Supabase SQL editor (or via the Supabase CLI) against the project
-- referenced by SUPABASE_URL / SUPABASE_KEY.
--
-- What uses what:
--   * `views`      — per-post view counter. Read + incremented on every blog
--                    post via /api/views/[slug] (getViewBySlug / addView).
--   * `views_sum()`— total view count, used by /api/views (getAllViews).
--
-- NOTE: the projects showcase no longer lives in Supabase — it moved to the
-- MongoDB `projects` collection (see frontend/app/api/projects/route.ts), which is
-- the same store the packages CMS uses and supports org-member self-service.
--
-- Key choice: SUPABASE_KEY is server-only (used in API routes, never shipped to
-- the client). Set it to the project's **service_role** key so writes bypass
-- RLS with no policies required.
-- ---------------------------------------------------------------------------

-- Per-post view counter -----------------------------------------------------
create table if not exists public.views (
  slug       text primary key,
  views      bigint not null default 0,
  created_at timestamptz not null default now()
);

-- Pause and drain old counter writers first (see frontend/README.md).
-- Retire the optional policies and grants from the previous anon-key setup.
-- Reads remain available. The application RPC runs as the service role.
begin;
drop policy if exists "views insertable" on public.views;
drop policy if exists "views updatable" on public.views;
revoke insert, update, delete, truncate on public.views from public, anon, authenticated;
grant select, insert, update on public.views to service_role;

create or replace function public.increment_view(post_slug text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.views as current_views (slug, views) values (post_slug, 1)
  on conflict (slug) do update set views = current_views.views + 1;
$$;
revoke execute on function public.increment_view(text) from public, anon, authenticated;
grant execute on function public.increment_view(text) to service_role;

-- Fail closed on inherited privileges or explicit column grants. Leave unrelated
-- roles alone and identify the deployment that needs manual grant cleanup.
do $verify$
declare
  client_role text;
begin
  foreach client_role in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(client_role, 'public.views', 'INSERT, UPDATE')
       or has_table_privilege(client_role, 'public.views', 'DELETE, TRUNCATE')
       or has_function_privilege(client_role, 'public.increment_view(text)', 'EXECUTE') then
      raise exception 'Unexpected direct view counter access for %', client_role;
    end if;
  end loop;
  if not has_function_privilege('service_role', 'public.increment_view(text)', 'EXECUTE') then
    raise exception 'Service role cannot execute increment_view';
  end if;
end
$verify$;
commit;

-- Total-views RPC (getAllViews) ---------------------------------------------
create or replace function public.views_sum()
returns bigint
language sql
stable
as $$ select coalesce(sum(views), 0) from public.views; $$;

-- ---------------------------------------------------------------------------
-- The service role bypasses RLS. Do not expose this key in client bundles.
-- Keep direct writes restricted to the server. Do not grant the RPC to anon.
