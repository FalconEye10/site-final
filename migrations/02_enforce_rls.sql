-- ==============================================================================
-- MIGRARE 02 / 03 — ÎNCĂRCARE (ENFORCEMENT) RLS
-- Interact Camena
-- ==============================================================================
-- !!! NU RULA ACEST FIȘIER ÎNAINTE SĂ FIE PUBLICAT CLIENTUL NOU !!!
-- După rulare, `anon` nu mai are acces la tabele (în afară de INSERT pe project_pitches
-- și EXECUTE pe authenticate_member). Clientul trebuie să trimită JWT-ul primit la login:
--   * supabase.ts: createClient(URL, KEY, { accessToken: async () => token })
--     (sau header global Authorization: Bearer <token>)
--   * supabase.realtime.setAuth(token) pentru canalele realtime din AuthContext
--   * eliminat seedDatabase() din App.tsx (rula pe client, înainte de login)
--   * functions/api/send-push.js și src/worker.js: cheia service_role DOAR din env
--     (nu din cod) — politica de mai jos nu mai permite citirea push_subscriptions cu anon
--
-- Prerequisite: 01_identity_jwt.sql rulat + jwt_secret setat + verificat că
--   authenticate_member returnează `token`.
-- Rollback: 03_rollback_open_policies.sql
-- Recomandat: rulează întâi pe un branch Supabase / proiect de test.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Funcții trigger pentru restricții pe coloane (SECURITY INVOKER: current_user
--    reflectă rolul real al apelantului. NU le face SECURITY DEFINER — ar vedea
--    mereu `postgres` și ar permite totul, ca în varianta veche.)
-- ------------------------------------------------------------------------------
-- Non-board pot modifica doar coloanele din TG_ARGV[0..n]; restul rămân neschimbate.
CREATE OR REPLACE FUNCTION private.restrict_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_allowed TEXT[] := TG_ARGV;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;                 -- postgres / service_role / migrări
  END IF;
  IF private.is_board() THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - v_allowed) IS DISTINCT FROM (to_jsonb(OLD) - v_allowed) THEN
    RAISE EXCEPTION 'Securitate: nu ai permisiunea de a modifica aceste câmpuri (%).', TG_TABLE_NAME
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- members: self-edit limitat + doar superadmin schimbă rol/funcție/username
CREATE OR REPLACE FUNCTION private.protect_members()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Securitate: id-ul nu poate fi modificat.' USING ERRCODE = '42501';
  END IF;

  IF (NEW.role IS DISTINCT FROM OLD.role
      OR NEW."boardPosition" IS DISTINCT FROM OLD."boardPosition"
      OR NEW.username IS DISTINCT FROM OLD.username
      OR NEW.user_id IS DISTINCT FROM OLD.user_id)
     AND NOT private.is_superadmin() THEN
    RAISE EXCEPTION 'Securitate: doar președintele/administratorul poate modifica rolul, funcția sau username-ul.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_board() THEN
    IF (to_jsonb(NEW) - ARRAY['avatar','nickname','phone','address','email','customFields','stats',
                              'has_seen_tutorial','login_count'])
       IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['avatar','nickname','phone','address','email','customFields','stats',
                              'has_seen_tutorial','login_count']) THEN
      RAISE EXCEPTION 'Securitate: nu poți modifica date financiare, de prezență sau de rol.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_members_escalation ON public.members;
DROP TRIGGER IF EXISTS trg_protect_members ON public.members;
CREATE TRIGGER trg_protect_members
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION private.protect_members();

-- INSERT: doar superadmin poate crea conturi Board / admin / cu username rezervat
CREATE OR REPLACE FUNCTION private.protect_members_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF NOT private.is_superadmin() AND (
       lower(coalesce(NEW.role, 'member')) NOT IN ('member', 'user', '')
       OR length(trim(coalesce(NEW."boardPosition", ''))) > 0
       OR lower(coalesce(NEW.username, '')) IN ('admin', 'stan.stefan')
       OR NEW.user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Securitate: doar președintele/administratorul poate crea conturi Board sau admin.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_protect_members_insert ON public.members;
CREATE TRIGGER trg_protect_members_insert BEFORE INSERT ON public.members
  FOR EACH ROW EXECUTE FUNCTION private.protect_members_insert();

-- Coloane JSONB indexate pe member_id (polls.votes, events.rsvps): un membru poate modifica DOAR cheia lui
CREATE OR REPLACE FUNCTION private.protect_member_keyed_jsonb()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $fn$
DECLARE
  v_col TEXT := TG_ARGV[0];
  v_me  TEXT := private.current_member_id();
  v_old JSONB;
  v_new JSONB;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR private.is_board() THEN RETURN NEW; END IF;
  v_old := coalesce(to_jsonb(OLD) -> v_col, '{}'::jsonb);
  v_new := coalesce(to_jsonb(NEW) -> v_col, '{}'::jsonb);
  IF jsonb_typeof(v_old) <> 'object' OR jsonb_typeof(v_new) <> 'object'
     OR (v_new - v_me) IS DISTINCT FROM (v_old - v_me) THEN
    RAISE EXCEPTION 'Securitate: poți modifica doar propriul vot / răspuns (%).', v_col USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_keyed_events ON public.events;
DROP TRIGGER IF EXISTS trg_keyed_polls  ON public.polls;
CREATE TRIGGER trg_keyed_events BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION private.protect_member_keyed_jsonb('rsvps');
CREATE TRIGGER trg_keyed_polls BEFORE UPDATE ON public.polls
  FOR EACH ROW EXECUTE FUNCTION private.protect_member_keyed_jsonb('votes');

DROP TRIGGER IF EXISTS trg_restrict_events   ON public.events;
DROP TRIGGER IF EXISTS trg_restrict_polls    ON public.polls;
DROP TRIGGER IF EXISTS trg_restrict_forum  ON public.forum_posts;
DROP TRIGGER IF EXISTS trg_restrict_news   ON public.news;
DROP TRIGGER IF EXISTS trg_restrict_proposals ON public.project_proposals;
CREATE TRIGGER trg_restrict_events BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION private.restrict_columns('rsvps', 'shifts');
CREATE TRIGGER trg_restrict_polls  BEFORE UPDATE ON public.polls
  FOR EACH ROW EXECUTE FUNCTION private.restrict_columns('votes');
CREATE TRIGGER trg_restrict_forum  BEFORE UPDATE ON public.forum_posts
  FOR EACH ROW EXECUTE FUNCTION private.restrict_columns('likes', 'comments');

CREATE TRIGGER trg_restrict_news BEFORE UPDATE ON public.news
  FOR EACH ROW EXECUTE FUNCTION private.restrict_columns('likes', 'comments', 'reactions');

-- project_proposals: autorul (sau Board) editează tot; ceilalți doar votează / se înscriu ca voluntari
CREATE OR REPLACE FUNCTION private.protect_proposals()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $fn$
DECLARE
  v_allowed TEXT[] := ARRAY['votes', 'interestedVolunteers'];
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF private.is_board() THEN RETURN NEW; END IF;
  IF OLD."authorId" = private.current_member_id() THEN
    v_allowed := ARRAY['title', 'description', 'votes', 'interestedVolunteers'];  -- autorul NU poate schimba status/budget/autor
  END IF;
  IF (to_jsonb(NEW) - v_allowed) IS DISTINCT FROM (to_jsonb(OLD) - v_allowed) THEN
    RAISE EXCEPTION 'Securitate: poți modifica doar voturile / înscrierea voluntarilor.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER trg_restrict_proposals BEFORE UPDATE ON public.project_proposals
  FOR EACH ROW EXECUTE FUNCTION private.protect_proposals();

REVOKE ALL ON FUNCTION private.restrict_columns(), private.protect_members(), private.protect_proposals(),
  private.protect_members_insert(), private.protect_member_keyed_jsonb() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 2. Șterge TOATE politicile existente pe tabelele aplicației (indiferent de nume)
-- ------------------------------------------------------------------------------
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('members','payments','events','absence_requests','project_proposals','project_pitches',
                        'news','polls','archived_polls','forum_posts','budget_transactions','budget_projects',
                        'budget_lines','budget_dues','budget_audit','budget_archives','kudos','suggestions',
                        'push_subscriptions')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 3. Drepturi la nivel de tabelă (RLS face restul)
-- ------------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT INSERT ON public.project_pitches TO anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, PUBLIC;

DO $$
BEGIN
  ALTER TABLE public.members             ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.payments            ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.events              ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.absence_requests    ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.project_proposals   ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.project_pitches     ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.news                ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.polls               ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.archived_polls      ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.forum_posts         ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.budget_transactions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.budget_projects     ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.budget_lines        ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.budget_dues         ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.budget_audit        ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.budget_archives     ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.kudos               ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.suggestions         ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.push_subscriptions  ENABLE ROW LEVEL SECURITY;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Politici
--    me = (select private.current_member_id())  — evaluat o singură dată pe query
-- ------------------------------------------------------------------------------

-- 4.1 members
CREATE POLICY members_select ON public.members FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY members_insert ON public.members FOR INSERT TO authenticated
  WITH CHECK ((select private.is_board()));   -- + trigger protect_members_insert (nu poate crea superadmin/board dacă nu ești superadmin)
CREATE POLICY members_update ON public.members FOR UPDATE TO authenticated
  USING      (id = (select private.current_member_id()) OR (select private.is_board()))
  WITH CHECK (id = (select private.current_member_id()) OR (select private.is_board()));
CREATE POLICY members_delete ON public.members FOR DELETE TO authenticated
  USING (
    (select private.is_superadmin())
    OR ((select private.is_finance())
        AND lower(coalesce(role, '')) NOT IN ('admin', 'board')
        AND length(trim(coalesce("boardPosition", ''))) = 0)
  );

-- 4.2 payments: membrul își vede doar plățile; board vede și scrie (UI-ul actual permite tot Board-ul)
CREATE POLICY payments_select ON public.payments FOR SELECT TO authenticated
  USING ("memberId" = (select private.current_member_id()) OR (select private.is_board()));
CREATE POLICY payments_insert ON public.payments FOR INSERT TO authenticated
  WITH CHECK ((select private.is_board()));
CREATE POLICY payments_update ON public.payments FOR UPDATE TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY payments_delete ON public.payments FOR DELETE TO authenticated
  USING ((select private.is_board()));

-- 4.3 events (membrii pot actualiza doar rsvps — vezi trigger)
CREATE POLICY events_select ON public.events FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY events_insert ON public.events FOR INSERT TO authenticated WITH CHECK ((select private.is_board()));
CREATE POLICY events_update ON public.events FOR UPDATE TO authenticated USING ((select private.is_member())) WITH CHECK ((select private.is_member()));
CREATE POLICY events_delete ON public.events FOR DELETE TO authenticated USING ((select private.is_board()));

-- 4.4 absence_requests
CREATE POLICY absence_select ON public.absence_requests FOR SELECT TO authenticated
  USING ("memberId" = (select private.current_member_id()) OR (select private.is_board()));
CREATE POLICY absence_insert ON public.absence_requests FOR INSERT TO authenticated
  WITH CHECK ((select private.is_board())
              OR ("memberId" = (select private.current_member_id())
                  AND coalesce(status, 'pending') = 'pending'
                  AND "reviewedBy" IS NULL AND "reviewedAt" IS NULL));
CREATE POLICY absence_update ON public.absence_requests FOR UPDATE TO authenticated
  USING      ((select private.is_board()) OR ("memberId" = (select private.current_member_id()) AND status = 'pending'))
  WITH CHECK ((select private.is_board()) OR ("memberId" = (select private.current_member_id()) AND status = 'pending'));
CREATE POLICY absence_delete ON public.absence_requests FOR DELETE TO authenticated
  USING ((select private.is_board()));

-- 4.5 project_proposals
CREATE POLICY proposals_select ON public.project_proposals FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY proposals_insert ON public.project_proposals FOR INSERT TO authenticated
  WITH CHECK ((select private.is_board())
              OR ("authorId" = (select private.current_member_id()) AND coalesce(status, 'pending') = 'pending'));
CREATE POLICY proposals_update ON public.project_proposals FOR UPDATE TO authenticated
  USING ((select private.is_member())) WITH CHECK ((select private.is_member()));   -- restricționat pe coloane prin trigger (protect_proposals)
CREATE POLICY proposals_delete ON public.project_proposals FOR DELETE TO authenticated
  USING ((select private.is_board()) OR "authorId" = (select private.current_member_id()));

-- 4.6 news
CREATE POLICY news_select ON public.news FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY news_insert ON public.news FOR INSERT TO authenticated WITH CHECK ((select private.is_board()));
CREATE POLICY news_update ON public.news FOR UPDATE TO authenticated USING ((select private.is_member())) WITH CHECK ((select private.is_member())); -- membrii: doar likes/comments (trigger)
CREATE POLICY news_delete ON public.news FOR DELETE TO authenticated USING ((select private.is_board()));

-- 4.7 polls (vot = UPDATE doar pe `votes`), archived_polls
CREATE POLICY polls_select ON public.polls FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY polls_insert ON public.polls FOR INSERT TO authenticated WITH CHECK ((select private.is_board()));
CREATE POLICY polls_update ON public.polls FOR UPDATE TO authenticated USING ((select private.is_member())) WITH CHECK ((select private.is_member()));
CREATE POLICY polls_delete ON public.polls FOR DELETE TO authenticated USING ((select private.is_board()));
CREATE POLICY archived_polls_select ON public.archived_polls FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY archived_polls_write  ON public.archived_polls FOR ALL TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));

-- 4.8 forum_posts (like/comentariu = UPDATE doar pe likes/comments)
CREATE POLICY forum_select ON public.forum_posts FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY forum_insert ON public.forum_posts FOR INSERT TO authenticated
  WITH CHECK ("authorId" = (select private.current_member_id()) OR (select private.is_board()));
CREATE POLICY forum_update ON public.forum_posts FOR UPDATE TO authenticated USING ((select private.is_member())) WITH CHECK ((select private.is_member()));
CREATE POLICY forum_delete ON public.forum_posts FOR DELETE TO authenticated
  USING ("authorId" = (select private.current_member_id()) OR (select private.is_board()));

-- 4.9 buget: citire și scriere Board (strângere la trezorier = înlocuiești is_board() cu is_finance() după ce restricționezi și UI-ul); cotizațiile proprii vizibile membrului
CREATE POLICY btrans_select ON public.budget_transactions FOR SELECT TO authenticated USING ((select private.is_board()));
CREATE POLICY btrans_write  ON public.budget_transactions FOR ALL TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY bproj_select  ON public.budget_projects FOR SELECT TO authenticated USING ((select private.is_board()));
CREATE POLICY bproj_write   ON public.budget_projects FOR ALL TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY blines_select ON public.budget_lines FOR SELECT TO authenticated USING ((select private.is_board()));
CREATE POLICY blines_write  ON public.budget_lines FOR ALL TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY bdues_select  ON public.budget_dues FOR SELECT TO authenticated
  USING ((select private.is_board())
         OR "memberId" = (select private.current_member_id())
         OR member_id  = (select private.current_member_id()));
CREATE POLICY bdues_write   ON public.budget_dues FOR ALL TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY baudit_select ON public.budget_audit FOR SELECT TO authenticated USING ((select private.is_board()));
-- jurnalul de audit: board poate ADĂUGA, nimeni nu poate modifica/șterge din client
CREATE POLICY baudit_insert ON public.budget_audit FOR INSERT TO authenticated WITH CHECK ((select private.is_board()));
CREATE POLICY barch_select  ON public.budget_archives FOR SELECT TO authenticated USING ((select private.is_board()));
CREATE POLICY barch_write   ON public.budget_archives FOR ALL TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));

-- 4.10 kudos
CREATE POLICY kudos_select ON public.kudos FOR SELECT TO authenticated USING ((select private.is_member()));
CREATE POLICY kudos_insert ON public.kudos FOR INSERT TO authenticated
  WITH CHECK ("fromId" = (select private.current_member_id()));
CREATE POLICY kudos_delete ON public.kudos FOR DELETE TO authenticated
  USING ((select private.is_board()) OR "fromId" = (select private.current_member_id()));

-- 4.11 suggestions: anonimele rămân vizibile doar board-ului
CREATE POLICY suggestions_select ON public.suggestions FOR SELECT TO authenticated
  USING ((select private.is_board()) OR "authorId" = (select private.current_member_id()));
CREATE POLICY suggestions_insert ON public.suggestions FOR INSERT TO authenticated
  WITH CHECK ("authorId" IS NULL OR "authorId" = (select private.current_member_id()));
CREATE POLICY suggestions_update ON public.suggestions FOR UPDATE TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY suggestions_delete ON public.suggestions FOR DELETE TO authenticated
  USING ((select private.is_board()));

-- 4.12 project_pitches: formular public (anon) cu limite; gestionare doar board
CREATE POLICY pitches_insert ON public.project_pitches FOR INSERT TO anon, authenticated
  WITH CHECK (
    length(trim(coalesce(title, '')))            BETWEEN 1 AND 200
    AND length(trim(coalesce("submitterName", ''))) BETWEEN 1 AND 120
    AND length(trim(coalesce("submitterEmail", ''))) BETWEEN 3 AND 200
    AND length(coalesce(description, ''))        <= 5000
    AND coalesce(status, 'pending') = 'pending'
    AND ("pdfUrl" IS NULL OR "pdfUrl" ~* '^(https://|data:application/pdf;base64,)')
    AND length(coalesce("submitterPhone", '')) <= 40
  );
CREATE POLICY pitches_select ON public.project_pitches FOR SELECT TO authenticated USING ((select private.is_board()));
CREATE POLICY pitches_update ON public.project_pitches FOR UPDATE TO authenticated
  USING ((select private.is_board())) WITH CHECK ((select private.is_board()));
CREATE POLICY pitches_delete ON public.project_pitches FOR DELETE TO authenticated USING ((select private.is_board()));

ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_endpoint_https;
ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_endpoint_https CHECK (
  endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)/'
) NOT VALID;   -- NOT VALID: nu valideaza randurile vechi, doar pe cele noi/modificate

-- 4.13 push_subscriptions: fiecare membru își gestionează doar abonamentele
--      (trimiterea în masă folosește service_role din backend, care ocolește RLS)
CREATE POLICY push_own ON public.push_subscriptions FOR ALL TO authenticated
  USING      (member_id = (select private.current_member_id()))
  WITH CHECK (member_id = (select private.current_member_id()));

-- ------------------------------------------------------------------------------
-- 5. Funcții RPC: doar ce trebuie, pe cine trebuie
-- ------------------------------------------------------------------------------
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.authenticate_member(TEXT, TEXT) TO anon, authenticated;

-- Parolă proprie: doar pentru identitatea din JWT
CREATE OR REPLACE FUNCTION public.change_member_password(
  p_member_id TEXT, p_old_password TEXT, p_new_password TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE v_cred private.member_credentials%ROWTYPE;
BEGIN
  IF private.current_member_id() IS NULL OR private.current_member_id() <> p_member_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Neautorizat.');
  END IF;
  IF length(trim(coalesce(p_new_password, ''))) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Noua parolă trebuie să aibă cel puțin 8 caractere.');
  END IF;
  IF p_new_password ~* '^camena-vol-' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Alege o parolă diferită de cea temporară.');
  END IF;

  SELECT * INTO v_cred FROM private.member_credentials WHERE member_id = p_member_id;
  IF v_cred.member_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Membrul nu a fost găsit.');
  END IF;
  IF v_cred.password_hash <> crypt(p_old_password, v_cred.password_hash) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Parola actuală este incorectă.');
  END IF;

  UPDATE private.member_credentials
     SET password_hash = crypt(p_new_password, gen_salt('bf', 10)),
         must_change_password = false, updated_at = NOW()
   WHERE member_id = p_member_id;
  RETURN jsonb_build_object('success', true, 'message', 'Parola a fost modificată cu succes!');
END;
$$;

-- Resetare de către board: JWT board + reconfirmarea parolei adminului;
-- doar superadmin poate reseta parola altui admin/board.
CREATE OR REPLACE FUNCTION public.admin_set_member_password(
  p_admin_member_id TEXT, p_admin_password TEXT, p_target_member_id TEXT, p_new_password TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_cred   private.member_credentials%ROWTYPE;
  v_target public.members%ROWTYPE;
BEGIN
  IF private.current_member_id() IS NULL
     OR private.current_member_id() <> p_admin_member_id
     OR NOT private.is_board() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Neautorizat: doar membrii Board pot reseta parole.');
  END IF;

  SELECT * INTO v_cred FROM private.member_credentials WHERE member_id = p_admin_member_id;
  IF v_cred.member_id IS NULL OR v_cred.password_hash <> crypt(p_admin_password, v_cred.password_hash) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Parola de administrator este incorectă.');
  END IF;

  SELECT * INTO v_target FROM public.members WHERE id = p_target_member_id;
  IF v_target.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Membrul țintă nu există.');
  END IF;
  IF (lower(coalesce(v_target.role, '')) IN ('admin', 'board')
      OR length(trim(coalesce(v_target."boardPosition", ''))) > 0
      OR lower(coalesce(v_target.username, '')) IN ('admin', 'stan.stefan'))
     AND v_target.id <> p_admin_member_id AND NOT private.is_superadmin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Doar președintele/administratorul poate reseta parola unui membru Board.');
  END IF;
  IF length(trim(coalesce(p_new_password, ''))) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Parola trebuie să aibă cel puțin 8 caractere.');
  END IF;

  INSERT INTO private.member_credentials (member_id, password_hash, must_change_password, updated_at)
  VALUES (p_target_member_id, crypt(p_new_password, gen_salt('bf', 10)), true, NOW())
  ON CONFLICT (member_id) DO UPDATE
    SET password_hash = excluded.password_hash, must_change_password = true, updated_at = NOW();

  RETURN jsonb_build_object('success', true, 'message', 'Parola a fost setată cu succes!');
END;
$$;

REVOKE ALL ON FUNCTION public.change_member_password(TEXT, TEXT, TEXT),
                       public.admin_set_member_password(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.change_member_password(TEXT, TEXT, TEXT),
                           public.admin_set_member_password(TEXT, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- ------------------------------------------------------------------------------
-- Teste de fum (rulează ca anon / ca membru simplu / ca admin, după ce ai token-uri):
--   anon:       select count(*) from members;                          -> permission denied
--   membru:     update members set role='admin' where id='<al lui>';   -> eroare 42501
--   membru:     insert into payments ...;                              -> RLS violation
--   board:      update members set "totalPaid"=... ;                   -> OK
--   trezorier:  insert into payments ...;                              -> OK
-- ------------------------------------------------------------------------------
