-- Apply once as the schema owner on the isolated synthetic project.
begin;
revoke all on schema sdv_site from public;
create table sdv_site.members (
  actor text primary key check (actor ~ '^fixture-[0-9a-f]{32}$'),
  erased boolean not null default false,
  newsletter_requested boolean not null default false,
  created_at timestamptz not null default now()
);
-- A roster is installed by the owner only after independent verification.
-- Never infer ownership from a mutable login. Lock the accepted binding until
-- the request commits so a concurrent revocation cannot pass it in flight.
create table sdv_site.bookmark_owners (
  subject text primary key check (subject ~ '^subject-[0-9a-f]{32}$'),
  login text not null unique check (login ~ '^source-[0-9a-f]{24}$'),
  actor text not null unique references sdv_site.members,
  verified boolean not null default false,
  generation uuid not null
);
-- Issue a new generation atomically on every roster change, including
-- re-verification of the very same subject. Never reuse a supplied value.
create function sdv_site.rotate_enrollment() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
  new.generation := gen_random_uuid();
  return new;
end $$;
create trigger rotate_enrollment before insert or update on sdv_site.bookmark_owners
  for each row execute function sdv_site.rotate_enrollment();
create function sdv_site.bookmark_actor(principal text, handle text, enrollment text) returns text
language sql security definer set search_path=pg_catalog as $$
  select o.actor from sdv_site.bookmark_owners o
  join sdv_site.members m on m.actor=o.actor
  where o.subject=principal and o.login=handle and o.verified and not m.erased
    and replace(o.generation::text,'-','')=enrollment
  for share of o for update of m
$$;
create table sdv_site.submissions (
  id uuid primary key,
  actor text not null references sdv_site.members,
  source text not null check (source in ('join','survey')),
  answers jsonb not null check (jsonb_typeof(answers)='object'),
  created_at timestamptz not null default now()
);
create index on sdv_site.submissions(actor,created_at);
create table sdv_site.bookmarks (
  id uuid primary key,
  actor text not null references sdv_site.members,
  name text not null,
  tag text not null,
  assets text[] not null,
  query_text text not null,
  created_at timestamptz not null default now()
);
create index on sdv_site.bookmarks(actor,created_at desc);
do $policies$
declare t text;
begin
  foreach t in array array['members','submissions','bookmarks'] loop
    execute format('alter table sdv_site.%I enable row level security', t);
    execute format('create policy own on sdv_site.%I to sdv_site_client
      using (actor=current_setting(''sdv.actor'',true))
      with check (actor=current_setting(''sdv.actor'',true))', t);
  end loop;
end $policies$;
-- Serialize intake, bookmark saves and erasure for one actor. Tombstones
-- cannot be cleared by the runtime, including on an intake retry.
create function sdv_site.open_member() returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare
  principal text := current_setting('sdv.actor',true);
  removed boolean;
begin
  insert into sdv_site.members(actor) values(principal) on conflict do nothing;
  select erased into strict removed from sdv_site.members where actor=principal for update;
  return not removed;
end $$;
create function sdv_site.erase_member() returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare principal text := current_setting('sdv.actor',true);
begin
  perform sdv_site.open_member();
  update sdv_site.members set erased=true,newsletter_requested=false where actor=principal;
  delete from sdv_site.submissions where actor=principal;
  delete from sdv_site.bookmarks where actor=principal;
end $$;
create function sdv_site.require_active() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.actor is distinct from current_setting('sdv.actor',true) or not sdv_site.open_member()
    then raise exception 'inactive member'; end if;
  return new;
end $$;
create trigger check_submission before insert on sdv_site.submissions
  for each row execute function sdv_site.require_active();
create trigger check_bookmark before insert on sdv_site.bookmarks
  for each row execute function sdv_site.require_active();
revoke all on all tables in schema sdv_site from public,sdv_site_client;
revoke all on all functions in schema sdv_site from public;
grant usage on schema sdv_site to sdv_site_client;
grant execute on function sdv_site.bookmark_actor(text,text,text) to sdv_site_client;
grant execute on function sdv_site.open_member(),sdv_site.erase_member() to sdv_site_client;
grant select(actor,erased),update(newsletter_requested) on sdv_site.members to sdv_site_client;
grant insert on sdv_site.submissions to sdv_site_client;
grant select,insert,delete on sdv_site.bookmarks to sdv_site_client;
commit;
