-- ==============================================================================
-- MIGRARE 01 / 03 — IDENTITATE PE BAZA DE DATE (JWT emis de authenticate_member)
-- Interact Camena — SIGUR DE RULAT ÎNAINTE DE ORICE MODIFICARE ÎN CLIENT
-- ==============================================================================
-- Ce face:
--   * Adaugă funcții helper (private.current_member_id / is_board / is_finance ...)
--   * Extinde authenticate_member: rate limiting, mesaj generic, returnează și `token`
--     (JWT HS256, role=authenticated, claim `member_id`) — clientul vechi ignoră câmpul nou
--   * Redefinește private.is_admin() (folosit de supabase_storage_policies.sql)
-- Ce NU face: nu schimbă nicio politică RLS și nu revocă nimic de la `anon`.
--   Aplicația existentă continuă să funcționeze neschimbată după această migrare.
--
-- PAS MANUAL OBLIGATORIU ÎNAINTE (o singură dată, în SQL Editor):
--   Supabase Dashboard -> Project Settings -> API -> JWT Settings -> "Legacy JWT secret"
--   (necesită ca secretul legacy HS256 să fie încă activ pe proiect). Apoi:
--
--     insert into private.app_secrets(name, value)
--     values ('jwt_secret', '<LEGACY JWT SECRET>')
--     on conflict (name) do update set value = excluded.value;
--
--   NU pune secretul în acest fișier și nu-l comite în git.
-- ==============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------------------------
-- 1. Secrete + log încercări de login (inaccesibile clienților)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.app_secrets (
  name  TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
ALTER TABLE private.app_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.app_secrets FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.login_attempts (
  id         BIGSERIAL PRIMARY KEY,
  identifier TEXT NOT NULL,
  success    BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS login_attempts_ident_time_idx
  ON private.login_attempts (identifier, created_at DESC);
ALTER TABLE private.login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.login_attempts FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 2. Semnare JWT HS256
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.b64url(p_data BYTEA)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT replace(replace(replace(translate(encode(p_data, 'base64'), '+/', '-_'), '=', ''), E'\n', ''), E'\r', '');
$$;

CREATE OR REPLACE FUNCTION private.sign_member_jwt(p_member_id TEXT, p_ttl INTERVAL DEFAULT INTERVAL '12 hours')
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, extensions, public, pg_temp
AS $
DECLARE
  v_secret  TEXT;
  v_header  TEXT;
  v_payload TEXT;
  v_unsigned TEXT;
BEGIN
  SELECT value INTO v_secret FROM private.app_secrets WHERE name = 'jwt_secret';
  IF v_secret IS NULL OR length(v_secret) < 16 THEN
    RETURN NULL;  -- secret neconfigurat: clientul continuă în modul vechi (anon)
  END IF;

  v_header  := private.b64url(convert_to('{"alg":"HS256","typ":"JWT"}', 'UTF8'));
  v_payload := private.b64url(convert_to(jsonb_build_object(
      'role',      'authenticated',
      'aud',       'authenticated',
      'iss',       'supabase',
      'iat',       extract(epoch FROM now())::BIGINT,
      'exp',       extract(epoch FROM now() + p_ttl)::BIGINT,
      'member_id', p_member_id
  )::TEXT, 'UTF8'));
  v_unsigned := v_header || '.' || v_payload;

  RETURN v_unsigned || '.' ||
         private.b64url(hmac(convert_to(v_unsigned, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'));
END;
$$;
REVOKE ALL ON FUNCTION private.sign_member_jwt(TEXT, INTERVAL) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 3. Helperi de identitate / rol (rolul se citește din DB, NU din JWT:
--    retrogradarea unui admin are efect imediat)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.current_member_id()
RETURNS TEXT
LANGUAGE sql STABLE
SET search_path = pg_catalog
AS $$
  SELECT NULLIF((SELECT auth.jwt()) ->> 'member_id', '');
$$;

CREATE OR REPLACE FUNCTION private.is_board()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.id = private.current_member_id()
      AND (
        lower(coalesce(m.role, '')) IN ('admin', 'board')
        OR length(trim(coalesce(m."boardPosition", ''))) > 0
        OR lower(coalesce(m.username, '')) IN ('admin', 'stan.stefan')
      )
  );
$$;

CREATE OR REPLACE FUNCTION private.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.id = private.current_member_id()
      AND (
        lower(coalesce(m.username, '')) IN ('admin', 'stan.stefan')
        OR (
          lower(coalesce(m."boardPosition", '')) ~ '(presedinte|președinte|president)'
          AND lower(coalesce(m."boardPosition", '')) NOT LIKE '%vice%'
        )
      )
  );
$$;

-- Finanțe = trezorier + superadmin (conform matricei din manual)
CREATE OR REPLACE FUNCTION private.is_finance()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT private.is_superadmin() OR EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.id = private.current_member_id()
      AND lower(coalesce(m."boardPosition", '')) LIKE '%trezorier%'
  );
$$;

-- Membru REAL al clubului: orice JWT `authenticated` (inclusiv cele emise de Supabase Auth la signup)
-- fara member_id valid in public.members este respins. Un membru sters isi pierde accesul imediat.
CREATE OR REPLACE FUNCTION private.is_member()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $
  SELECT EXISTS (SELECT 1 FROM public.members m WHERE m.id = private.current_member_id());
$;

-- Compatibilitate cu supabase_storage_policies.sql (folosea auth.uid(), inexistent aici)
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT private.is_board(); $$;

REVOKE ALL ON FUNCTION private.current_member_id(), private.is_board(), private.is_superadmin(),
                       private.is_finance(), private.is_member(), private.is_admin() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION private.current_member_id(), private.is_board(), private.is_superadmin(),
                           private.is_finance(), private.is_member(), private.is_admin() TO authenticated, service_role;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. authenticate_member v2: rate limit, mesaj generic, token
--    * 5 eșecuri / 15 min / identificator -> blocare temporară
--    * mesaj identic pentru "utilizator inexistent" și "parolă greșită"
--    * potrivirea după NUME e eliminată (ambiguă); rămân username/email/id/username normalizat
--    * forma răspunsului rămâne {success, member, must_change_password} + `token`
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.authenticate_member(p_identifier TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_member public.members%ROWTYPE;
  v_cred   private.member_credentials%ROWTYPE;
  v_clean  TEXT;
  v_norm   TEXT;
  v_key    TEXT;
  v_fails  INT;
  v_ok     BOOLEAN := FALSE;
  v_generic CONSTANT TEXT := 'Nume de utilizator sau parolă incorectă.';
BEGIN
  IF p_identifier IS NULL OR length(trim(p_identifier)) = 0
     OR p_password IS NULL OR length(trim(p_password)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Te rugăm să introduci numele de utilizator și parola.');
  END IF;
  IF length(p_identifier) > 100 OR length(p_password) > 200 THEN
    RETURN jsonb_build_object('success', false, 'error', v_generic);
  END IF;

  v_clean := lower(trim(p_identifier));
  v_norm  := lower(regexp_replace(v_clean, '[^a-z0-9]', '', 'g'));

  SELECT * INTO v_member FROM public.members
  WHERE lower(username) = v_clean
     OR lower(email) = v_clean
     OR lower(id) = v_clean
     OR lower(regexp_replace(coalesce(username, ''), '[^a-z0-9]', '', 'g')) = v_norm
  ORDER BY (CASE WHEN lower(username) = v_clean THEN 1 WHEN lower(id) = v_clean THEN 2 ELSE 3 END), id
  LIMIT 1;

  -- Limita se aplica pe CONTUL rezolvat (nu pe textul tastat), deci "stan.stefan", "stan-stefan" etc. partajeaza aceeasi limita.
  -- Lacat advisory: cererile paralele nu pot depasi limita.
  v_key := coalesce(v_member.id, 'unknown:' || left(v_norm, 60));
  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));

  SELECT count(*) INTO v_fails
  FROM private.login_attempts
  WHERE identifier = v_key AND NOT success AND created_at > now() - INTERVAL '15 minutes';

  IF v_fails >= 5 THEN
    RETURN jsonb_build_object('success', false,
      'error', 'Prea multe încercări eșuate. Încearcă din nou peste 15 minute.');
  END IF;

  IF v_member.id IS NOT NULL THEN
    SELECT * INTO v_cred FROM private.member_credentials WHERE member_id = v_member.id;
  END IF;

  IF v_cred.member_id IS NOT NULL THEN
    v_ok := (v_cred.password_hash = crypt(p_password, v_cred.password_hash));
  ELSE
    PERFORM crypt(p_password, gen_salt('bf', 10));   -- același cost: nu se poate deduce dacă utilizatorul există
  END IF;

  IF NOT v_ok THEN
    INSERT INTO private.login_attempts(identifier, success) VALUES (v_key, false);
    RETURN jsonb_build_object('success', false, 'error', v_generic);
  END IF;

  INSERT INTO private.login_attempts(identifier, success) VALUES (v_key, true);
  IF random() < 0.02 THEN
    DELETE FROM private.login_attempts WHERE created_at < now() - INTERVAL '2 days';
  END IF;
  UPDATE private.member_credentials SET last_login = NOW() WHERE member_id = v_member.id;

  RETURN jsonb_build_object(
    'success', true,
    'member', to_jsonb(v_member),
    'must_change_password', v_cred.must_change_password,
    'token', private.sign_member_jwt(v_member.id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.authenticate_member(TEXT, TEXT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.authenticate_member(TEXT, TEXT) TO anon, authenticated;

DO $
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.members WHERE username IS NOT NULL GROUP BY lower(username) HAVING count(*) > 1) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS members_username_lower_uidx ON public.members (lower(username)) WHERE username IS NOT NULL;
  ELSE
    RAISE NOTICE 'Duplicate în members.username: indexul unic NU a fost creat. Rezolvă duplicatele și rulează din nou.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.members WHERE email IS NOT NULL GROUP BY lower(email) HAVING count(*) > 1) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS members_email_lower_uidx ON public.members (lower(email)) WHERE email IS NOT NULL;
  ELSE
    RAISE NOTICE 'Duplicate în members.email: indexul unic NU a fost creat. Rezolvă duplicatele și rulează din nou.';
  END IF;
END $;

COMMIT;

-- Verificare după rulare (cu secretul setat):
--   select (public.authenticate_member('<user>', '<parola>') ->> 'token') is not null;
