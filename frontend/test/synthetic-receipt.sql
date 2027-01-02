-- Synthetic, single-row GraphQL accounting drill. Install as the isolated
-- migration login, after the staging metering schema. No table privileges
-- are added to either application role.
begin;
do $$
begin
  if current_database() <> 'sdv_synthetic_ha' or current_user <> 'sdv_migrate40'
    or session_user <> current_user or pg_is_in_recovery() then
    raise exception 'Expected the synthetic writer';
  end if;
end $$;

-- Only this drill writes these markers. Unrelated reservations do not
-- establish the one-row intent, even if their status and key match.
create table sdv_access.fixture_intents (
  request_id uuid primary key references sdv_access.requests on delete cascade
);
revoke all on sdv_access.fixture_intents from public, sdv_access_client;

create function sdv_access.fixture_receipt(token_digest text, rid uuid, outcome integer)
returns text language plpgsql security definer set search_path = pg_catalog as $$
declare
  admission integer;
  receipt sdv_access.requests;
begin
  if current_database() <> 'sdv_synthetic_ha' or session_user <> 'sdv_access_client'
     or rid is null or outcome is null or outcome not in (200,503) then
    return 'denied';
  end if;
  -- Reserve locks the account and checks current eligibility before deduplication.
  -- A unique ID collision alone is never proof of payment.
  admission := sdv_access.reserve(token_digest,rid,'graphql',1);
  if admission = 200 then
    if sdv_access.finish(rid,outcome) is not true then
      raise exception 'Cannot settle synthetic request';
    end if;
    insert into sdv_access.fixture_intents values (rid);
    return 'settled';
  end if;
  if admission = 429 then return 'limited'; end if;
  if admission is distinct from 409 then return 'denied'; end if;
  select r.* into receipt from sdv_access.requests r
    join sdv_access.keys k on k.account=r.account and k.id=r.key_id
    where k.digest=token_digest and r.request_id=rid and r.operation='graphql'
    for share of r;
  if not found then return 'conflict'; end if;
  if receipt.status is null then return 'pending'; end if;
  if not exists (select from sdv_access.fixture_intents where request_id=rid)
    then return 'conflict'; end if;
  if receipt.status <> outcome or receipt.charged is distinct from (outcome=200)
    then return 'conflict'; end if;
  return 'confirmed';
end $$;
revoke all on function sdv_access.fixture_receipt(text,uuid,integer) from public;
grant execute on function sdv_access.fixture_receipt(text,uuid,integer) to sdv_access_client;
commit;
