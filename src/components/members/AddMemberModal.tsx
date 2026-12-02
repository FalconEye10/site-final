import { useState, useEffect, useId, useRef, type RefObject } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Key, Copy, Check, ShieldCheck, RefreshCw } from 'lucide-react';
import { toast } from '../ui/Toast';
import { calculateDebt } from '../../utils/finance';
import { updateMemberInDB, logScoreAudit } from '../../utils/supabaseService';
import { supabase } from '../../supabase';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface AddMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: any[];
  onAddMember: (newMember: any) => void;
  currentUserObj?: any;
}

const easeOut: [number, number, number, number] = [0.23, 1, 0.32, 1];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessibility helper for modal dialogs: moves focus into the dialog on open,
 * restores it on close, closes on Escape (unless blocked) and traps Tab.
 */
function useDialogA11y(
  active: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onEscape: () => void,
  escapeBlocked: boolean,
) {
  const onEscapeRef = useRef(onEscape);
  const blockedRef = useRef(escapeBlocked);

  useEffect(() => {
    onEscapeRef.current = onEscape;
    blockedRef.current = escapeBlocked;
  });

  useEffect(() => {
    if (!active) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    containerRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const inside = !!activeEl && container.contains(activeEl);

      if (e.key === 'Escape') {
        if (e.defaultPrevented || blockedRef.current) return;
        if (!inside && activeEl !== document.body) return;
        e.preventDefault();
        onEscapeRef.current();
        return;
      }

      if (e.key !== 'Tab') return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getClientRects().length > 0,
      );
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!inside) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (activeEl === first || activeEl === container)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef]);
}

export function AddMemberModal({ isOpen, onClose, members, onAddMember, currentUserObj }: AddMemberModalProps) {
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('member');
  const [status, setStatus] = useState('active');
  const [boardPosition, setBoardPosition] = useState('');
  const [joinDate, setJoinDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [tempPassword, setTempPassword] = useState('');
  const [adminAuthPassword, setAdminAuthPassword] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<{ name: string; username: string; pass: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useBodyScrollLock(isOpen);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const uid = useId();
  const titleId = `${uid}-title`;
  const fid = (field: string) => `${uid}-${field}`;
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, dialogRef, onClose, isSubmitting);

  // După crearea contului formularul dispare: mută focusul pe dialog ca să nu se piardă.
  useEffect(() => {
    if (createdCredentials) dialogRef.current?.focus({ preventScroll: true });
  }, [createdCredentials]);

  const generateAutoPassword = (selectedRole: string) => {
    // 12 caractere aleatoare criptografic (fără tipar previzibil)
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const body = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
    return `${selectedRole === 'admin' ? 'A' : 'V'}${body}!`;
  };

  useEffect(() => {
    if (isOpen) {
      setTempPassword(generateAutoPassword(role));
      setAdminAuthPassword('');
      setCreatedCredentials(null);
      setCopied(false);
    }
  }, [isOpen, role]);

  const handleNameChange = (val: string) => {
    setName(val);
    const generated = val
      .toLowerCase()
      .replace(/\s+/g, '.')
      .replace(/ț/g, 't')
      .replace(/ș/g, 's')
      .replace(/ă/g, 'a')
      .replace(/î/g, 'i')
      .replace(/â/g, 'a')
      .replace(/[^a-z0-9.]/g, '');
    setUsername(generated);
  };

  const handleRoleChange = (newRole: string) => {
    setRole(newRole);
    setTempPassword(generateAutoPassword(newRole));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Numele complet este obligatoriu.');
      return;
    }

    setIsSubmitting(true);

    let maxIdNum = 0;
    members.forEach((m) => {
      if (m.id && m.id.startsWith('M')) {
        const num = parseInt(m.id.substring(1), 10);
        if (!isNaN(num) && num > maxIdNum) {
          maxIdNum = num;
        }
      }
    });
    const nextNum = maxIdNum + 1;
    const newId = `M${nextNum.toString().padStart(3, '0')}`;

    const calculatedDebtVal = calculateDebt(joinDate, 0);
    const firstWord = name.trim().split(' ')[0] || name.trim();
    const finalPassword = tempPassword.trim() || generateAutoPassword(role);
    if (finalPassword.length < 8) {
      toast.error('Parola temporară trebuie să aibă cel puțin 8 caractere.');
      setIsSubmitting(false);
      return;
    }

    const newMember = {
      id: newId,
      name: name.trim(),
      nickname: nickname.trim() || firstWord,
      username: username.trim() || `voluntar.${nextNum}`,
      email: `${(username.trim() || `voluntar.${nextNum}`).toLowerCase()}@club.ro`,
      phone: phone.trim(),
      role: role,
      avatar: '',
      joinDate: new Date(joinDate).toISOString(),
      presences: 0,
      excusedAbsences: 0,
      unexcusedAbsences: 0,
      totalPaid: 0,
      totalDebt: calculatedDebtVal,
      status: status,
      boardPosition: role === 'admin' ? boardPosition.trim() : null,
      attendanceRate: '100%',
      qualification: status === 'passive' ? 'Pasiv' : 'Excelent',
      payments: [],
    };

    try {
      if (!adminAuthPassword || adminAuthPassword.trim().length === 0) {
        toast.error('Te rugăm să introduci parola ta de administrator pentru a autoriza crearea contului.');
        setIsSubmitting(false);
        return;
      }

      // PASUL 1: Verificare prealabilă și strictă a parolei de administrator ÎNAINTE de orice scriere
      const adminIdent = currentUserObj?.id || currentUserObj?.username || '';
      const { data: authCheck, error: authErr } = await supabase.rpc('authenticate_member', {
        p_identifier: adminIdent,
        p_password: adminAuthPassword.trim(),
      });

      if (authErr || !authCheck || !authCheck.success) {
        toast.error(authCheck?.error || 'Parola de administrator este incorectă.');
        setIsSubmitting(false);
        return;
      }

      const authedMember = authCheck.member;
      const isAdminRole =
        (authedMember?.role || '').toLowerCase() === 'admin' ||
        authedMember?.username === 'admin' ||
        authedMember?.username === 'stan.stefan';

      if (!isAdminRole) {
        toast.error('Neautorizat: Doar un administrator de sistem poate crea membri noi.');
        setIsSubmitting(false);
        return;
      }

      // PASUL 2: Inserare profil membru în baza de date
      await updateMemberInDB(newMember);

      // PASUL 3: Setare parolă securizată în tabela privată de credențiale
      const { data: passRes, error: passErr } = await supabase.rpc('admin_set_member_password', {
        p_admin_member_id: adminIdent,
        p_admin_password: adminAuthPassword.trim(),
        p_target_member_id: newMember.id,
        p_new_password: finalPassword,
      });

      if (passErr || (passRes && !passRes.success)) {
        // Rollback imediat: ștergem membrul din baza de date pentru a preveni profile orfane sau duplicate
        try {
          await supabase.from('members').delete().eq('id', newMember.id);
        } catch (rollbackErr) {
          console.error('Eroare la rollback membru:', rollbackErr);
        }
        toast.error(passRes?.error || passErr?.message || 'Eroare la setarea parolei securizate.');
        setIsSubmitting(false);
        return;
      }

      // PASUL 4: Jurnalizare acțiune administrativă în audit
      await logScoreAudit({
        adminId: currentUserObj?.id,
        adminName: currentUserObj?.name || currentUserObj?.username || 'Admin',
        adminUsername: currentUserObj?.username,
        targetMemberId: newMember.id,
        targetMemberName: newMember.name,
        action: 'MEMBER_CREATE',
        reason: `Adăugat membru nou: ${newMember.name} (Rol: ${newMember.role === 'admin' ? 'Board - ' + (newMember.boardPosition || 'Admin') : 'Voluntar'})`,
      });

      // PASUL 5: Notificare și actualizare stare locală DOAR după succes deplin 100%
      onAddMember(newMember);
      setCreatedCredentials({
        name: newMember.name,
        username: newMember.username,
        pass: finalPassword,
      });

      toast.success(`Membrul ${newMember.name} a fost creat.`);
    } catch (err: any) {
      console.error(err);
      toast.error('Eroare la înregistrarea membrului.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const textToCopy = `Salut ${createdCredentials.name}!\nDatele tale de conectare pe platforma Interact Camena sunt:\nUtilizator: ${createdCredentials.username}\nParolă temporară: ${createdCredentials.pass}${currentOrigin ? `\n🌐 Link: ${currentOrigin}` : ''}\n(La prima conectare îți poți schimba parola din profil).`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success('Datele de conectare au fost copiate în clipboard!');
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      console.error('Eroare la copierea în clipboard:', err);
      toast.error('Nu s-au putut copia datele în clipboard. Copiază-le manual.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 font-[family-name:var(--font-ui)] overscroll-contain">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#101D34]/60"
            aria-hidden="true"
            onClick={onClose}
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.2, ease: easeOut }}
            className="relative w-full max-w-3xl bg-[color:var(--paper-card)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-4 sm:p-8 h-[90dvh] max-h-[740px] flex flex-col font-[family-name:var(--font-ui)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] z-10 overflow-hidden focus:outline-none"
          >
            <div className="flex justify-between items-center mb-4 sm:mb-6 pb-3 sm:pb-4 border-b border-[color:var(--line)] shrink-0">
              <div>
                <h2 id={titleId} className="text-lg sm:text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Adaugă Membru Nou</h2>
                <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-0.5 font-[family-name:var(--font-ui)]">
                  Creează profilul și generează automat parola temporară distinctă.
                </p>
              </div>
              <button
                type="button"
                aria-label="Închide"
                onClick={onClose}
                className="p-2 hover:bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] rounded-[4px] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {createdCredentials ? (
              <div className="space-y-5 py-3 overflow-y-auto overscroll-contain flex-1 min-h-0 pr-1 -mr-1 touch-pan-y animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none font-[family-name:var(--font-ui)]" style={{ WebkitOverflowScrolling: 'touch' }}>
                <div className="p-6 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-center space-y-3">
                  <ShieldCheck size={26} aria-hidden="true" className="mx-auto text-[color:var(--ok)]" />
                  <h3 className="text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
                    Contul a fost creat
                  </h3>
                  <p className="text-sm text-[color:var(--ink-soft)] max-w-md mx-auto font-[family-name:var(--font-ui)]">
                    Trimite datele de mai jos voluntarului pe WhatsApp.
                  </p>

                  <div className="bg-[color:var(--paper-card)] p-4 rounded-[6px] border border-[color:var(--line)] text-left font-[family-name:var(--font-ui)] tabular-nums text-xs sm:text-sm text-[color:var(--ink)] space-y-1.5 mt-4 select-all shadow-xs">
                    <p><strong>Utilizator:</strong> {createdCredentials.username}</p>
                    <p><strong>Parolă:</strong> {createdCredentials.pass}</p>
                  </div>
                </div>

                <div className="flex gap-3 font-[family-name:var(--font-ui)]">
                  <button
                    type="button"
                    onClick={handleCopyCredentials}
                    className="flex-1 py-3 btn-civic-primary font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-[background-color,border-color,color,box-shadow] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)]"
                  >
                    {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
                    {copied ? 'Copiat' : 'Copiază mesajul pentru WhatsApp'}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-3 btn-civic-secondary text-xs sm:text-sm font-bold transition-[background-color,border-color,color,box-shadow] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)]"
                  >
                    Închide
                  </button>
                </div>
              </div>
            ) : (
              <form className="space-y-4 overflow-y-auto overscroll-contain flex-1 min-h-0 pr-1 -mr-1 scrollbar-thin touch-pan-y font-[family-name:var(--font-ui)]" style={{ WebkitOverflowScrolling: 'touch' }} onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={fid('name')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Nume Complet (Obligatoriu)
                    </label>
                    <input
                      id={fid('name')}
                      name="name"
                      autoComplete="off"
                      type="text"
                      value={name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      required
                      className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                      placeholder="Ion Popescu"
                    />
                  </div>
                  <div>
                    <label htmlFor={fid('nickname')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Poreclă / Nickname
                    </label>
                    <input
                      id={fid('nickname')}
                      name="nickname"
                      autoComplete="off"
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                      placeholder="Ionuț"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={fid('username')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Username (Autentificare)
                    </label>
                    <input
                      id={fid('username')}
                      name="username"
                      autoComplete="off"
                      spellCheck={false}
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label htmlFor={fid('temp-password')} className="block text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                        Parolă Inițială Temporară
                      </label>
                      <button
                        type="button"
                        onClick={() => setTempPassword(generateAutoPassword(role))}
                        className="text-xs text-[color:var(--rotary-blue)] font-bold hover:underline flex items-center gap-1 font-[family-name:var(--font-ui)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
                      >
                        <RefreshCw size={11} aria-hidden="true" /> Generează alta
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id={fid('temp-password')}
                        name="temp-password"
                        autoComplete="new-password"
                        spellCheck={false}
                        type="text"
                        value={tempPassword}
                        onChange={(e) => setTempPassword(e.target.value)}
                        required
                        className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm font-mono font-bold text-[color:var(--warn)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--warn)] transition-colors"
                      />
                      <Key size={15} aria-hidden="true" className="absolute right-3.5 top-3 text-[color:var(--warn)] pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px]">
                  <label htmlFor={fid('admin-password')} className="block text-xs font-bold text-[color:var(--warn)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Confirmare: parola ta de administrator
                  </label>
                  <input
                    id={fid('admin-password')}
                    name="admin-password"
                    autoComplete="new-password"
                    spellCheck={false}
                    type="password"
                    value={adminAuthPassword}
                    onChange={(e) => setAdminAuthPassword(e.target.value)}
                    required
                    placeholder="Introdu parola ta de administrator"
                    className="w-full px-4 py-2 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--warn)] font-[family-name:var(--font-ui)]"
                  />
                </div>

                <div>
                  <label htmlFor={fid('phone')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Telefon
                  </label>
                  <input
                    id={fid('phone')}
                    name="phone"
                    autoComplete="off"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                    placeholder="07XX..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor={fid('role')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Rol
                    </label>
                    <select
                      id={fid('role')}
                      name="role"
                      autoComplete="off"
                      value={role}
                      onChange={(e) => handleRoleChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                    >
                      <option value="member">Voluntar</option>
                      <option value="admin">Board</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor={fid('status')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Status Membru
                    </label>
                    <select
                      id={fid('status')}
                      name="status"
                      autoComplete="off"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                    >
                      <option value="active">Activ</option>
                      <option value="passive">Pasiv</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor={fid('join-date')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Data Intrării (Datorii)
                    </label>
                    <input
                      id={fid('join-date')}
                      name="join-date"
                      autoComplete="off"
                      type="date"
                      value={joinDate}
                      onChange={(e) => setJoinDate(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                    />
                  </div>
                </div>

                {role === 'admin' && (
                  <div>
                    <label htmlFor={fid('board-position')} className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Funcție Board (ex: Secretar, Trezorier)
                    </label>
                    <input
                      id={fid('board-position')}
                      name="board-position"
                      autoComplete="off"
                      type="text"
                      value={boardPosition}
                      onChange={(e) => setBoardPosition(e.target.value)}
                      required
                      placeholder="Trezorier"
                      className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                    />
                  </div>
                )}

                <div className="pt-3 pb-1 sticky bottom-0 bg-[color:var(--paper-card)] border-t border-[color:var(--line)] z-10 font-[family-name:var(--font-ui)] shrink-0">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 btn-civic-primary rounded-[4px] font-bold text-xs sm:text-sm font-[family-name:var(--font-ui)] disabled:opacity-50 shadow-xs cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)]"
                  >
                    {isSubmitting ? 'Se creează contul…' : 'Validare și Creare Profil + Parolă'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
