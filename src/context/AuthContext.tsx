import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase, setAccessToken, getAccessTokenExpiry } from '../supabase';
import { isBoardMember } from '../utils/permissions';

interface AuthContextType {
  session: any | null;
  user: any | null;
  memberProfile: any | null;
  loading: boolean;
  isAdmin: boolean;
  login: (identifier: string, pass: string) => Promise<{ error?: any }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  memberProfile: null,
  loading: true,
  isAdmin: false,
  login: async () => ({}),
  logout: async () => {},
  refreshProfile: async () => {},
});

function getMemberIdFromStorage(): string | null {
  try {
    return JSON.parse(localStorage.getItem('active_member_session') || 'null')?.id ?? null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<any | null>(null);
  const [user, setUser] = useState<any | null>(null);
  const [memberProfile, setMemberProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfileById = async (memberId: string) => {
    try {
      const [mRes, pRes] = await Promise.allSettled([
        supabase.from('members').select('*').eq('id', memberId).maybeSingle(),
        supabase.from('payments').select('id, "memberId", "memberName", amount, month, date, status').eq('memberId', memberId)
      ]);

      const freshMember = mRes.status === 'fulfilled' && !mRes.value.error && mRes.value.data
        ? mRes.value.data
        : null;

      const payments = pRes.status === 'fulfilled' && !pRes.value.error && pRes.value.data
        ? pRes.value.data.filter((p: any) => p.status !== 'Anulat')
        : [];

      // Dacă între timp s-a făcut logout, ignorăm răspunsul întârziat (altfel sesiunea "reînvie" fără token)
      if (!localStorage.getItem('active_member_session')) return;

      if (freshMember) {
        const pSum = payments.reduce((acc: number, p: any) => acc + (Number(p.amount) || 0), 0);
        const safeTotalPaid = Math.max(Number(freshMember.totalPaid || 0), pSum);
        const enrichedMember = {
          ...freshMember,
          totalPaid: safeTotalPaid,
          payments
        };

        setMemberProfile(enrichedMember);
        localStorage.setItem('active_member_session', JSON.stringify(enrichedMember));

        const usrObj = {
          id: enrichedMember.id,
          email: enrichedMember.email,
          role: enrichedMember.role,
          user_metadata: {
            name: enrichedMember.name,
            role: enrichedMember.role,
            username: enrichedMember.username,
          },
        };
        setUser(usrObj);
        setSession({ user: usrObj, token: `sess_${enrichedMember.id}` });
      }
    } catch (err) {
      console.warn('Eroare la reîmprospătarea profilului:', err);
    }
  };

  useEffect(() => {
    let mounted = true;

    // Verificăm sesiunea activă stocată securizat
    const initSession = async () => {
      try {
        const stored = localStorage.getItem('active_member_session');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && parsed.id) {
            // Re-validăm existența în baza de date
            const { data: freshMember, error: fetchError } = await supabase
              .from('members')
              .select('*')
              .eq('id', parsed.id)
              .maybeSingle();

            // Fără profil confirmat de server (token expirat/invalid sau membru șters) nu mai avem sesiune.
            // Păstrăm profilul local doar la eroare de rețea, când token-ul încă e valid.
            // Erorile PostgREST au `code`; un eșec de rețea nu are.
            const networkOnly = Boolean(fetchError) && !(fetchError as any).code;
            if (!freshMember && !networkOnly) {
              localStorage.removeItem('active_member_session');
              setAccessToken(null);
              return;
            }

            if (mounted) {
              const activeMember = freshMember || parsed;
              const usrObj = {
                id: activeMember.id,
                email: activeMember.email,
                role: activeMember.role,
                user_metadata: {
                  name: activeMember.name,
                  role: activeMember.role,
                  username: activeMember.username,
                },
              };
              setMemberProfile(activeMember);
              setUser(usrObj);
              setSession({ user: usrObj, token: `sess_${activeMember.id}` });

              if (freshMember) {
                localStorage.setItem('active_member_session', JSON.stringify(freshMember));
              }
            }
          }
        }
      } catch (e) {
        console.warn('Sesiune locală invalidă:', e);
        localStorage.removeItem('active_member_session');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initSession();

    // Re-check profile on window focus or mobile tab resume (wake up)
    let syncTimer: any = null;
    const handleWakeup = () => {
      if (document.visibilityState === 'visible') {
        if (syncTimer) clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
          const stored = localStorage.getItem('active_member_session');
          if (stored) {
            try {
              const parsed = JSON.parse(stored);
              if (parsed?.id) fetchProfileById(parsed.id);
            } catch (err) {
              // Ignore JSON parse errors on invalid storage
            }
          }
        }, 350);
      }
    };

    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('focus', handleWakeup);

    // Supabase realtime channel for member session profile updates
    const channel = supabase
      .channel('auth_profile_sync_' + Date.now())
      // Refetch doar când se schimbă rândul PROPRIU (altfel fiecare client reîncărca profilul la orice modificare din club)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, (payload: any) => {
        const me = getMemberIdFromStorage();
        const row = payload?.new || payload?.old;
        if (me && row?.id === me) handleWakeup();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, (payload: any) => {
        const me = getMemberIdFromStorage();
        const row = payload?.new || payload?.old;
        if (me && row?.memberId === me) handleWakeup();
      })
      .subscribe();

    return () => {
      mounted = false;
      if (syncTimer) clearTimeout(syncTimer);
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
      supabase.removeChannel(channel);
    };
  }, []);

  // Deconectare automată când expiră token-ul (12 h), ca să nu rămână o interfață "logată" fără drepturi reale.
  useEffect(() => {
    if (!session) return;
    const exp = getAccessTokenExpiry();
    if (!exp) return;
    const ms = Math.max(0, exp * 1000 - Date.now());
    const timer = setTimeout(() => {
      void logout();
    }, Math.min(ms, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [session]);

  const refreshProfile = async () => {
    if (memberProfile?.id) {
      await fetchProfileById(memberProfile.id);
    }
  };

  const login = async (identifier: string, pass: string) => {
    try {
      const cleanIdentifier = identifier.trim();
      const cleanPassword = pass.trim();

      if (!cleanIdentifier || !cleanPassword) {
        return { error: { message: 'Te rugăm să introduci numele de utilizator și parola.' } };
      }

      // 1. Apelăm funcția securizată RPC din Supabase Database
      const { data, error } = await supabase.rpc('authenticate_member', {
        p_identifier: cleanIdentifier,
        p_password: cleanPassword,
      });

      if (error) {
        console.error('RPC Authentication Error:', error);
        return {
          error: {
            message:
              'Baza de date nu a putut procesa autentificarea. Asigură-te că scriptul SQL a fost rulat în Supabase.',
          },
        };
      }

      if (!data || data.success === false) {
        // Acces strict refuzat dacă parola sau utilizatorul nu se potrivesc
        return {
          error: {
            message: data?.error || 'Nume de utilizator sau parolă incorectă.',
          },
        };
      }

      // Autentificare Reușită
      const member = data.member;
      const usrObj = {
        id: member.id,
        email: member.email,
        role: member.role,
        user_metadata: {
          name: member.name,
          role: member.role,
          username: member.username,
        },
      };

      // JWT emis de baza de date: pe el se bazează politicile RLS. Se setează ÎNAINTE de orice cerere ulterioară.
      setAccessToken(typeof data.token === 'string' ? data.token : null);

      setMemberProfile(member);
      setUser(usrObj);
      setSession({ user: usrObj, token: `sess_${member.id}` });
      localStorage.setItem('active_member_session', JSON.stringify(member));

      return { error: null };
    } catch (err: any) {
      console.error('Fatal Login Exception:', err);
      return { error: { message: err.message || 'Eroare neașteptată la autentificare.' } };
    }
  };

  const logout = async () => {
    localStorage.removeItem('active_member_session');
    setAccessToken(null);
    setSession(null);
    setUser(null);
    setMemberProfile(null);
  };

  const isAdmin = Boolean(
    memberProfile?.role?.toLowerCase() === 'admin' ||
    isBoardMember(memberProfile)
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        memberProfile,
        loading,
        isAdmin,
        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
