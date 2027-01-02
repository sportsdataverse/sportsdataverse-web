-- Only the synthetic loopback trial after lib/neon/schema.sql, on an empty DB.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'sdv_bookmark_trial' OR current_user <> 'bookmark_trial'
      OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
      OR EXISTS (SELECT FROM sdv_site.members)
  THEN RAISE EXCEPTION 'Requires an empty local bookmark trial'; END IF;
END $$;
CREATE SCHEMA trial;
REVOKE ALL ON SCHEMA trial FROM PUBLIC;
-- Only the rehearsal writer can mutate during a handoff.
REVOKE INSERT, DELETE ON sdv_site.bookmarks FROM sdv_site_client;
REVOKE EXECUTE ON FUNCTION sdv_site.erase_member(), sdv_site.open_member() FROM sdv_site_client;
CREATE TABLE trial.owners (
  legacy text PRIMARY KEY CHECK (legacy ~ '^source-[a-f0-9]{24}$'),
  actor text NOT NULL UNIQUE CHECK (actor ~ '^fixture-[a-f0-9]{32}$'),
  verified boolean NOT NULL CHECK (verified),
  erased boolean NOT NULL DEFAULT false
);
CREATE TABLE trial.legacy (
  id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  owner text NOT NULL REFERENCES trial.owners(legacy),
  doc jsonb NOT NULL
);
CREATE TABLE trial.snapshot (LIKE trial.legacy INCLUDING ALL);
CREATE TABLE trial.control (
  singleton boolean PRIMARY KEY CHECK (singleton),
  phase text NOT NULL CHECK (phase IN ('seed','copy','target','frozen','returned')),
  expected int NOT NULL DEFAULT 0,
  copied int NOT NULL DEFAULT 0,
  last_id text NOT NULL DEFAULT '',
  applied int NOT NULL DEFAULT 0,
  newest int NOT NULL DEFAULT 0,
  CHECK (applied <= newest AND copied <= expected)
);
INSERT INTO trial.control(singleton,phase) VALUES (true,'seed');
CREATE TABLE trial.events (
  seq int PRIMARY KEY,
  side text NOT NULL CHECK (side IN ('copy','target')),
  event jsonb NOT NULL
);
CREATE TABLE trial.removed (id text PRIMARY KEY);
CREATE VIEW trial.mapped AS
  SELECT ('00000000'||l.id)::uuid AS id, o.actor, l.doc->>'name' AS name,
    l.doc->>'tag' AS tag, ARRAY(SELECT jsonb_array_elements_text(l.doc->'assets')) AS assets,
    l.doc->>'sql' AS query_text, (l.doc->>'created_at')::timestamptz AS created_at
  FROM trial.legacy l JOIN trial.owners o ON o.legacy=l.owner;
COMMIT;
