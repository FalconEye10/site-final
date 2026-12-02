import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Eye, EyeOff, ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LoginStoryPanel } from './LoginStoryPanel';

interface WelcomeLoginProps {
  onLoginSuccess: (username: string) => void;
}

// Chenarul câmpurilor: 55% cerneală peste hârtie. Rămâne ≥ 3:1 față de foaie în modul luminos și în cel întunecat.
const FIELD_VARS = {
  '--field-border': 'color-mix(in srgb, var(--ink) 55%, var(--paper-card))',
} as React.CSSProperties;

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--paper-card)]';

const FIELD_LABEL = 'mb-1.5 block text-sm font-semibold text-[color:var(--ink)]';

const FIELD_INPUT = `block min-h-[48px] w-full rounded-[4px] border border-[color:var(--field-border)] bg-[color:var(--paper)] px-3.5 py-3 text-base text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] transition-colors motion-reduce:transition-none focus:border-[color:var(--rotary-blue)] ${FOCUS_RING}`;

export function WelcomeLogin({ onLoginSuccess }: WelcomeLoginProps) {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const reduceMotion = useReducedMotion();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanIdentifier = identifier.trim();
    const cleanPassword = password.trim();

    if (!cleanIdentifier) {
      setError('Introduceți numele de utilizator sau ID-ul de membru.');
      return;
    }
    if (!cleanPassword) {
      setError('Introduceți parola de acces.');
      return;
    }

    setIsLoading(true);

    try {
      const { error: loginErr } = await login(cleanIdentifier, cleanPassword);

      if (loginErr) {
        if (loginErr.message?.includes('Invalid login credentials')) {
          setError('Nume de utilizator sau parolă incorectă.');
        } else {
          setError(loginErr.message || 'Eroare la autentificare.');
        }
      } else {
        onLoginSuccess(cleanIdentifier.toLowerCase());
      }
    } catch (err: any) {
      console.error('Supabase Login Error:', err);
      setError(`Eroare tehnică: ${err.message || 'Conexiunea a eșuat.'}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="login-shell flex min-h-[100dvh] w-full flex-col bg-[color:var(--paper)] font-[family-name:var(--font-ui)] text-[color:var(--ink)] selection:bg-[color:var(--rotary-gold)] selection:text-[#101D34] md:grid md:h-[100dvh] md:grid-cols-[0.9fr_1.1fr] md:overflow-hidden lg:grid-cols-[1.08fr_0.92fr]"
      style={FIELD_VARS}
    >
      {/* 1. Stânga: tabla clubului */}
      <div className="order-2 flex h-auto w-full md:order-1 md:h-full md:overflow-y-auto">
        <LoginStoryPanel />
      </div>

      {/* 2. Dreapta: foaia de autentificare */}
      <main className="relative order-1 flex w-full items-center justify-center bg-[color:var(--paper)] p-5 sm:p-8 md:order-2 md:overflow-y-auto lg:p-10">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: 'easeOut' }}
          className="o-paper my-auto w-full max-w-[440px] px-6 pb-6 pt-10 sm:px-8 sm:pb-8"
        >
          <span className="o-staple" aria-hidden="true" />

          {/* Antet foaie */}
          <div className="flex items-center justify-between gap-3">
            <img
              src="/logo.png"
              alt="Interact Club Camena Piatra-Neamț"
              className="block h-8 w-auto min-w-0 object-contain sm:h-9"
            />
            <span className="o-stamp shrink-0 whitespace-nowrap">Portal membri</span>
          </div>

          <h1 className="mt-6 font-[family-name:var(--font-display)] text-[1.75rem] font-semibold leading-[1.1] text-[color:var(--ink)] xl:text-[2.5rem]">
            Bine ai revenit
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[color:var(--ink-soft)]">
            Aici găsești calendarul de proiecte, prezențele și evidența cotizațiilor.
          </p>

          {/* Formular autentificare */}
          <form onSubmit={handleLogin} className="mt-7 space-y-5">
            <div>
              <label htmlFor="login-identifier" className={FIELD_LABEL}>
                Utilizator sau ID de membru
              </label>
              <input
                id="login-identifier"
                name="username"
                type="text"
                placeholder="Ex: prenume.nume sau M012…"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setError('');
                }}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                className={FIELD_INPUT}
                required
              />
            </div>

            <div>
              <label htmlFor="login-password" className={FIELD_LABEL}>
                Parolă de acces
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Introdu parola contului"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  autoComplete="current-password"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'login-error' : undefined}
                  className={`${FIELD_INPUT} pr-12`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ascunde parola' : 'Arată parola'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-[4px] text-[color:var(--ink-soft)] transition-colors hover:text-[color:var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] motion-reduce:transition-none"
                  title={showPassword ? 'Ascunde parola' : 'Arată parola'}
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  className="overflow-hidden"
                >
                  <div
                    id="login-error"
                    role="alert"
                    aria-live="polite"
                    className="flex items-start gap-2 text-sm font-semibold text-[color:var(--bad)]"
                  >
                    <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="leading-snug">{error}</div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="space-y-3 pt-1">
              <button
                type="submit"
                disabled={isLoading}
                className={`flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-[color:var(--rotary-blue)] px-5 text-base font-semibold text-[color:var(--paper)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--rotary-blue)_85%,var(--ink))] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
              >
                {isLoading && (
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                )}
                <span>{isLoading ? 'Se verifică datele…' : 'Intră în cont'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  window.location.hash = '';
                }}
                className={`flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] border border-[color:var(--field-border)] bg-transparent px-4 text-sm font-semibold text-[color:var(--ink)] transition-colors hover:bg-[color:var(--paper)] motion-reduce:transition-none ${FOCUS_RING}`}
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                <span>Înapoi la pagina principală</span>
              </button>
            </div>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
