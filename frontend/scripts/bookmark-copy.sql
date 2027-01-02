-- Disposable local rehearsal only. Apply as the schema owner after lib/neon/schema.sql.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'sdv_bookmark_trial'
      OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
      OR EXISTS (SELECT FROM sdv_site.bookmarks)
  THEN RAISE EXCEPTION 'Requires an empty local bookmark trial'; END IF;
END $$;
CREATE TABLE sdv_site.bookmark_copy_progress (
  singleton boolean PRIMARY KEY CHECK (singleton),
  cursor_count integer NOT NULL CHECK (cursor_count >= 0),
  manifest text NOT NULL,
  journal_prefix text NOT NULL
);
-- The checkpoint and bookmark rows commit together. No grants to the site client.
REVOKE ALL ON sdv_site.bookmark_copy_progress FROM PUBLIC, sdv_site_client;
COMMIT;
