-- Sync schema columns and enable Row Level Security on all public tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS ad_views INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS app_secrets (
  id INTEGER PRIMARY KEY DEFAULT 1,
  github_client_id TEXT NOT NULL DEFAULT '',
  github_client_secret TEXT NOT NULL DEFAULT ''
);

DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
