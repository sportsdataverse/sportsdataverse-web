-- Install as the schema owner on a disposable fixture database only.
begin;
do $guard$
begin
  if current_database() not in ('sdv_bookmark_trial','sdv_synthetic_ha')
      or exists (select 1 from pg_roles where rolname='sdv_route_reader' and
        (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication)) then
    raise exception 'Dedicated bookmark trial required';
  end if;
end $guard$;

-- One operator-issued lease for the isolated reader. A new server must
-- never accept a lease copied from its predecessor during a restore.
create table sdv_site.private_lease (
    singleton boolean primary key default true check (singleton),
    principal text not null, handle text not null, enrollment text not null,
    started timestamptz not null default pg_postmaster_start_time(),
    issued timestamptz not null default clock_timestamp()
);
revoke all on sdv_site.private_lease from public, sdv_route_reader;

-- The trusted service binds the three arguments to an enrolled session.
-- No caller-provided actor, SQL, text or arbitrary database operation.
create function sdv_site.private_bookmarks(principal text, handle text, enrollment text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  member_id text;
begin
  perform 1 from sdv_site.private_lease l
  where l.principal=$1 and l.handle=$2 and l.enrollment=$3
    and l.started=pg_postmaster_start_time()
    and clock_timestamp() >= l.issued and clock_timestamp() < l.issued+interval '15 minutes'
    for share;
  if not found then return null; end if;
  member_id := sdv_site.bookmark_actor(principal,handle,enrollment);
  if member_id is null then return null; end if;
  return (
    select coalesce(jsonb_agg(b.id order by b.created_at desc,b.id),'[]'::jsonb)
    from (select id,created_at from sdv_site.bookmarks
          where actor=member_id order by created_at desc,id limit 200) b
  );
end $$;
revoke all on function sdv_site.private_bookmarks(text,text,text) from public;
grant usage on schema sdv_site to sdv_route_reader;
grant execute on function sdv_site.private_bookmarks(text,text,text) to sdv_route_reader;
commit;
