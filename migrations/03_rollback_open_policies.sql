-- ==============================================================================
-- MIGRARE 03 / 03 — ROLLBACK DE URGENȚĂ la modelul vechi (anon are acces larg)
-- ==============================================================================
-- Folosește DOAR dacă după 02_enforce_rls.sql aplicația se blochează și ai nevoie
-- de timp ca să repari clientul. Redeschide baza de date publicului — temporar!
-- Revino la 02 cât mai repede.
-- Nu restaurează vechile versiuni ale change_member_password / admin_set_member_password
-- (cele noi acceptă doar apel cu JWT); reia-le din supabase_schema.sql dacă e nevoie.
-- ==============================================================================
BEGIN;

DROP TRIGGER IF EXISTS trg_protect_members ON public.members;
DROP TRIGGER IF EXISTS trg_protect_members_insert ON public.members;
DROP TRIGGER IF EXISTS trg_keyed_events ON public.events;
DROP TRIGGER IF EXISTS trg_keyed_polls ON public.polls;
DROP TRIGGER IF EXISTS trg_restrict_events ON public.events;
DROP TRIGGER IF EXISTS trg_restrict_polls  ON public.polls;
DROP TRIGGER IF EXISTS trg_restrict_forum  ON public.forum_posts;
DROP TRIGGER IF EXISTS trg_restrict_news ON public.news;
DROP TRIGGER IF EXISTS trg_restrict_proposals ON public.project_proposals;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;

  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('CREATE POLICY open_all ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', r.tablename);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
