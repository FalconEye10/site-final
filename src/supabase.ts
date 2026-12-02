import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://lsuxzfblbkqpcolujdlo.supabase.co';
// Cheia ANON este publică prin design (ajunge oricum în bundle); accesul real e dat de RLS + JWT-ul membrului.
// Poate fi suprascrisă la build cu VITE_SUPABASE_ANON_KEY.
const SUPABASE_ANON_KEY: string =
  (import.meta as any).env?.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxzdXh6ZmJsYmtxcGNvbHVqZGxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwNTA1ODksImV4cCI6MjEwMTYyNjU4OX0.YWO1JIeEuXTdtm-MAWFdKNHSYb4YPcOOEPmllMu02sU';

const TOKEN_KEY = 'active_member_token';

/** Decodează câmpul `exp` (secunde) dintr-un JWT, fără a-l valida (validarea o face serverul). */
function readExp(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

function isUsable(token: string | null): token is string {
  if (!token) return false;
  const exp = readExp(token);
  return exp !== null && exp * 1000 > Date.now() + 5000;
}

let accessToken: string | null = null;
try {
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  if (isUsable(stored)) accessToken = stored;
  else if (stored) localStorage.removeItem(TOKEN_KEY);
} catch {
  /* storage indisponibil */
}

/**
 * Clientul trimite JWT-ul membrului (emis de RPC-ul authenticate_member) la fiecare cerere.
 * Fără token (utilizator nelogat) cade pe cheia anon: RLS permite doar login și formularul public de pitch-uri.
 * Notă: cu opțiunea `accessToken`, `supabase.auth.*` este dezactivat — aplicația nu îl folosește.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  accessToken: async () => accessToken ?? SUPABASE_ANON_KEY,
});

export function getAccessToken(): string | null {
  return accessToken;
}

export function getAccessTokenExpiry(): number | null {
  return accessToken ? readExp(accessToken) : null;
}

/** Setează (sau șterge, cu null) token-ul de sesiune și îl propagă către canalele realtime. */
export function setAccessToken(token: string | null): void {
  accessToken = isUsable(token) ? token : null;
  try {
    if (accessToken) localStorage.setItem(TOKEN_KEY, accessToken);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
  try {
    supabase.realtime.setAuth(accessToken ?? SUPABASE_ANON_KEY);
  } catch {
    /* ignore */
  }
}
