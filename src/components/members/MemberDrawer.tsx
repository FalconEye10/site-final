import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, CheckCircle2, AlertCircle, Calendar as CalendarIcon, FileText, 
  Phone, RotateCcw, TrendingUp, User, Trash2,
  Edit3, PlusCircle, CreditCard, Sparkles
} from 'lucide-react';
import { toast } from '../ui/Toast';
import { calculateDebt, calculateQualification, generateMemberLedger, getFeeForMonth } from '../../utils/finance';
import { computeMemberMilestones } from '../../utils/milestones';
import { updateMemberFields, revertLatestTreasuryPayment, deleteMemberFromDB, TreasuryPayment, logScoreAudit } from '../../utils/supabaseService';
import { formatRomaniaDate } from '../../utils/romaniaTime';
import { PaymentModal } from '../finance/PaymentModal';
import { supabase } from '../../supabase';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface MemberDrawerProps {
  member: any;
  onClose: () => void;
  onUpdateMember: (updatedMember: any) => void;
  onMemberDeleted?: (deletedMemberId: string) => void;
  isAdmin: boolean;
  currentUserObj?: any;
}

export function MemberDrawer({ member, onClose, onUpdateMember, onMemberDeleted, isAdmin, currentUserObj }: MemberDrawerProps) {
  const [activeTab, setActiveTab] = useState<'finance' | 'activity' | 'profile' | 'achievements'>('finance');
  const [isEditing, setIsEditing] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<TreasuryPayment | null>(null);

  useBodyScrollLock(true);


  // AlertDialog state for Revert Payment
  const [receiptToRevert, setReceiptToRevert] = useState<TreasuryPayment | null>(null);

  const [payments, setPayments] = useState<any[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [memberKudosCount, setMemberKudosCount] = useState(0);

  // Listen to escape key for closing modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPaymentModalOpen && !selectedReceipt && !receiptToRevert) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isPaymentModalOpen, selectedReceipt, receiptToRevert]);

  // Load kudos count for achievements tab
  useEffect(() => {
    async function loadKudos() {
      try {
        const { data } = await supabase.from('kudos').select('*');
        if (data) {
          const count = data.filter((k: any) => {
            const targetId = k.toId || k.to_id || k.recipient_id;
            const targetName = k.toName || k.to_name || k.recipient_name;
            return (
              (targetId && String(targetId).toLowerCase() === String(member.id).toLowerCase()) ||
              (targetName && member.name && targetName.toLowerCase() === member.name.toLowerCase())
            );
          }).length;
          setMemberKudosCount(count);
        }
      } catch (err) {
        console.error("Failed to load kudos count", err);
      }
    }
    loadKudos();
  }, [member.id, member.name]);

  const loadPayments = useCallback(async () => {
    setLoadingPayments(true);
    try {
      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .eq('memberId', member.id.toString());
      if (error) throw error;
      const list = (data || [])
        .filter((p: any) => p.status !== 'Anulat')
        .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setPayments(list);
    } catch (err) {
      console.error("Failed to load payments for member", err);
    } finally {
      setLoadingPayments(false);
    }
  }, [member.id]);

  useEffect(() => {
    loadPayments();

    const channel = supabase
      .channel(`payments_${member.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `memberId=eq.${member.id}` }, () => {
        loadPayments();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [member.id, loadPayments]);

  // Edit profile form states
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone || '');
  const [role, setRole] = useState(member.role || 'member');
  const [username, setUsername] = useState(member.username || '');
  const [nickname, setNickname] = useState(member.nickname || '');
  const [hours, setHours] = useState<number>(member.stats?.hours ?? member.hours ?? (member.presences ? member.presences * 2 : 0));
  const [presences, setPresences] = useState(member.presences || 0);
  const [excusedAbsences, setExcusedAbsences] = useState(member.excusedAbsences || 0);
  const [unexcusedAbsences, setUnexcusedAbsences] = useState(member.unexcusedAbsences || 0);
  const [customMilestones, setCustomMilestones] = useState<any[]>(member.customMilestones || member.stats?.customMilestones || []);
  const [joinDate, setJoinDate] = useState(() => member.joinDate ? member.joinDate.split('T')[0] : new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState(member.status || 'active');
  const [boardPosition, setBoardPosition] = useState(member.boardPosition || '');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminAuthPassword, setAdminAuthPassword] = useState('');

  // Add Custom Milestone form states
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDesc, setNewMilestoneDesc] = useState('');
  const [newMilestoneBadge, setNewMilestoneBadge] = useState('');
  const [newMilestoneIcon, setNewMilestoneIcon] = useState('🏆');

  // Delete member confirmation modal state
  const [isDeletingMember, setIsDeletingMember] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    setName(member.name);
    setPhone(member.phone || '');
    setRole(member.role || 'member');
    setUsername(member.username || '');
    setNickname(member.nickname || '');
    setHours(member.stats?.hours ?? member.hours ?? (member.presences ? member.presences * 2 : 0));
    setPresences(member.presences || 0);
    setExcusedAbsences(member.excusedAbsences || 0);
    setUnexcusedAbsences(member.unexcusedAbsences || 0);
    setCustomMilestones(member.customMilestones || member.stats?.customMilestones || []);
    setJoinDate(member.joinDate ? member.joinDate.split('T')[0] : new Date().toISOString().split('T')[0]);
    setStatus(member.status || 'active');
    setBoardPosition(member.boardPosition || '');
  }, [member]);

  const handleDeleteMember = async () => {
    setIsDeletingMember(true);
    try {
      const adminName = currentUserObj?.name || currentUserObj?.username || 'Admin';
      const adminUsername = currentUserObj?.username;

      await logScoreAudit({
        adminId: currentUserObj?.id,
        adminName,
        adminUsername,
        targetMemberId: member.id,
        targetMemberName: member.name,
        action: 'MEMBER_DELETE',
        reason: `ȘTERGERE MEMBRU: Definitiv din baza de date ${member.name} (ID: ${member.id})`
      });

      await deleteMemberFromDB(member.id);
      toast.success(`Membrul ${member.name} a fost șters cu succes.`);
      onMemberDeleted?.(member.id);
      onClose();
    } catch (err) {
      console.error(err);
      toast.error('Eroare la ștergerea membrului.');
    } finally {
      setIsDeletingMember(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const { rate, qualification } = calculateQualification(Number(presences), Number(excusedAbsences), Number(unexcusedAbsences), status, role);

    const profileFields = {
      name,
      phone,
      role,
      username,
      nickname,
      hours: Number(hours),
      stats: { ...(member.stats || {}), hours: Number(hours), customMilestones },
      presences: Number(presences),
      excusedAbsences: Number(excusedAbsences),
      unexcusedAbsences: Number(unexcusedAbsences),
      customMilestones,
      joinDate: new Date(joinDate).toISOString(),
      status,
      boardPosition: role === 'admin' ? boardPosition.trim() : null,
      attendanceRate: rate,
      qualification
    };
    const updatedMember = { ...member, ...profileFields };

    try {
      const adminName = currentUserObj?.name || currentUserObj?.username || 'Admin';
      const adminUsername = currentUserObj?.username;

      await updateMemberFields(member.id, profileFields);

      // Dacă s-a introdus o parolă nouă pentru membru de către admin
      if (adminNewPassword && adminNewPassword.trim().length > 0) {
        if (adminNewPassword.trim().length < 8) {
          toast.error('Parola nouă trebuie să aibă cel puțin 8 caractere.');
          return;
        }
        if (!adminAuthPassword || adminAuthPassword.trim().length === 0) {
          toast.error('Te rugăm să introduci parola ta de administrator pentru a autoriza resetarea parolei.');
          return;
        }

        const { data: passRes, error: passErr } = await supabase.rpc('admin_set_member_password', {
          p_admin_member_id: currentUserObj?.id || currentUserObj?.username || '',
          p_admin_password: adminAuthPassword.trim(),
          p_target_member_id: member.id,
          p_new_password: adminNewPassword.trim()
        });

        if (passErr || (passRes && !passRes.success)) {
          toast.error(passRes?.error || passErr?.message || 'Eroare la setarea noii parole (verifică parola ta de admin).');
          return;
        } else {
          toast.success(`Parola pentru ${member.name} a fost actualizată!`);
          setAdminNewPassword('');
          setAdminAuthPassword('');
        }
      }
      
      await logScoreAudit({
        adminId: currentUserObj?.id,
        adminName,
        adminUsername,
        targetMemberId: member.id,
        targetMemberName: member.name,
        action: 'MEMBER_EDIT',
        reason: `EDITARE PROFIL: Modificare date cont pentru ${member.name}`
      });

      onUpdateMember(updatedMember);
      setIsEditing(false);
      toast.success('Profilul a fost salvat cu succes.');
    } catch (err) {
      console.error(err);
      toast.error('Eroare la salvarea profilului.');
    }
  };


  const handleConfirmRevert = async () => {
    if (!receiptToRevert) return;

    const isLatest = payments.length > 0 && payments[0].id === receiptToRevert.id;
    if (!isLatest) {
      toast.error("Doar ultima plată înregistrată poate fi anulată.");
      return;
    }

    try {
      const { newTotalPaid, newStatus } = await revertLatestTreasuryPayment(
        member.id,
        receiptToRevert.id,
        receiptToRevert.amount
      );

      onUpdateMember({ ...member, totalPaid: newTotalPaid, status: newStatus });
      setReceiptToRevert(null);
      toast.success(`Plata ${receiptToRevert.id} a fost anulată.`);
    } catch (err) {
      console.error(err);
      toast.error("Eroare la anularea plății.");
    }
  };

  const dynamicMonths = generateMemberLedger(member.joinDate, member.totalPaid || 0);
  const debt = calculateDebt(member.joinDate, member.totalPaid || 0);
  const isClear = debt === 0;
  const computedStatus = isClear ? 'active' : 'debtor';

  const { rate, qualification, percentage } = calculateQualification(
    member.presences || 0,
    member.excusedAbsences || 0,
    member.unexcusedAbsences || 0,
    member.status,
    member.role
  );

  const validReceipts = payments.filter((r: any) => r.status !== 'Anulat');
  const lastReceipt = validReceipts[0];
  const unpaidBreakdown = dynamicMonths.filter(m => m.status === 'Neachitat');

  // Initials for avatar
  const initials = member.name
    ? member.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()
    : 'M';

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-[#101D34]/60 font-[family-name:var(--font-ui)] tabular-nums">
      {/* Backdrop overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0"
        onClick={onClose}
      />

      {/* Centered White Modal (Bottom Sheet on mobile, centered modal on sm+) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 16 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="relative w-full max-w-4xl max-h-[94vh] sm:max-h-[90vh] bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] rounded-[4px] z-[151] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-6 bg-[color:var(--paper)] border-b border-[color:var(--line)] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            {/* Square Initials or Photo Avatar */}
            {(member.avatar || member.photo_url || member.photoUrl) ? (
              <img
                src={member.avatar || member.photo_url || member.photoUrl}
                alt={member.name}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-[4px] object-cover border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] shrink-0 shadow-xs"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] font-bold text-base sm:text-lg flex items-center justify-center shrink-0 font-[family-name:var(--font-ui)]">
                {initials}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-semibold text-[color:var(--ink)] tracking-tight font-[family-name:var(--font-display)] truncate">{member.name}</h2>
                {member.nickname && (
                  <span className="text-sm text-[color:var(--ink-soft)] font-normal font-[family-name:var(--font-ui)] tabular-nums">({member.nickname})</span>
                )}
              </div>

              <p className="mt-1 flex items-center gap-1.5 flex-wrap text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                <span className="font-semibold text-[color:var(--ink)]">
                  {member.role === 'admin' ? (member.boardPosition || 'Board') : 'Voluntar'}
                </span>
                <span aria-hidden="true">·</span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${computedStatus === 'active' ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`}>
                  <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${computedStatus === 'active' ? 'bg-[color:var(--ok)]' : 'bg-[color:var(--bad)]'}`} />
                  {computedStatus === 'active' ? 'La zi' : `Restanțier (${debt} lei)`}
                </span>
              </p>
              {/* Calificativ de prezență, ștampilat */}
              <span
                className={`o-stamp mt-2 ${qualification === 'Critic' ? 'o-stamp--bad' : qualification === 'Satisfăcător' ? 'o-stamp--gold' : qualification === 'Excelent' || qualification === 'Foarte Bine' ? 'o-stamp--ok' : ''}`}
                title="Calificativ de prezență"
              >
                {qualification} {rate}
              </span>
            </div>
          </div>

          {/* Action Buttons & Close */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <>
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-bold rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--bad)] border border-[color:var(--line)] transition-colors flex items-center gap-1.5 font-[family-name:var(--font-ui)] cursor-pointer"
                  title="Șterge membrul"
                >
                  <Trash2 size={14} />
                  <span className="hidden sm:inline">Șterge</span>
                </button>
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-bold rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] transition-colors flex items-center gap-1.5 font-[family-name:var(--font-ui)] cursor-pointer"
                >
                  <Edit3 size={14} />
                  <span className="hidden sm:inline">{isEditing ? 'Vizualizează' : 'Editează profilul'}</span>
                  <span className="sm:hidden">{isEditing ? 'Vezi' : 'Editează'}</span>
                </button>
              </>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--ink-soft)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] transition-colors cursor-pointer"
              aria-label="Închide"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Tab Navigation (Scrollable Horizontally on Small Screens) */}
        {!isEditing && (
          <div className="px-4 sm:px-6 bg-[color:var(--paper)] border-b border-[color:var(--line)] flex gap-4 sm:gap-8 text-sm font-semibold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] overflow-x-auto no-scrollbar whitespace-nowrap">
            <button
              onClick={() => setActiveTab('finance')}
              className={`py-3 sm:py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'finance'
                  ? 'border-[color:var(--ink)] text-[color:var(--ink)] font-bold'
                  : 'border-transparent hover:text-[color:var(--ink)]'
              }`}
            >
              <CreditCard size={16} />
              Sinteză Financiară
            </button>

            <button
              onClick={() => setActiveTab('activity')}
              className={`py-3 sm:py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'activity'
                  ? 'border-[color:var(--ink)] text-[color:var(--ink)] font-bold'
                  : 'border-transparent hover:text-[color:var(--ink)]'
              }`}
            >
              <TrendingUp size={16} />
              Activitate & Prezențe
            </button>

            <button
              onClick={() => setActiveTab('achievements')}
              className={`py-3 sm:py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'achievements'
                  ? 'border-[color:var(--ink)] text-[color:var(--ink)] font-bold'
                  : 'border-transparent hover:text-[color:var(--ink)]'
              }`}
            >
              <Sparkles size={16} className="text-[color:var(--warn)]" />
              Pașaport & Insigne
            </button>

            <button
              onClick={() => setActiveTab('profile')}
              className={`py-3 sm:py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'border-[color:var(--ink)] text-[color:var(--ink)] font-bold'
                  : 'border-transparent hover:text-[color:var(--ink)]'
              }`}
            >
              <User size={16} />
              Date Contact & Profil
            </button>
          </div>
        )}

        {/* Content Area */}
        <div 
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 sm:space-y-6 bg-[color:var(--paper-card)] font-[family-name:var(--font-ui)] touch-pan-y"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {isEditing ? (
            /* Edit Form */
            <form onSubmit={handleSaveProfile} className="space-y-5 max-w-2xl mx-auto font-[family-name:var(--font-ui)]">
              <div className="pb-3 border-b border-[color:var(--line)] flex justify-between items-center">
                <h3 className="text-base font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)]">Editează profilul</h3>
                <button type="button" onClick={() => setIsEditing(false)} className="text-xs sm:text-sm text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] font-[family-name:var(--font-ui)] cursor-pointer">
                  Anulează
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Nume Complet</label>
                  <input type="text" value={name} onChange={e => setName(e.target.value)} required className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]" />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Poreclă (Nickname)</label>
                  <input type="text" value={nickname} onChange={e => setNickname(e.target.value)} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Username</label>
                  <input type="text" value={username} onChange={e => setUsername(e.target.value)} required className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]" />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                      Resetează Parola (Opțional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setAdminNewPassword(role === 'admin' ? `Camena-Admin-${Math.floor(1000 + Math.random() * 9000)}!` : `Camena-Vol-${Math.floor(1000 + Math.random() * 9000)}!`)}
                      className="text-xs text-[color:var(--rotary-blue)] font-bold hover:underline font-[family-name:var(--font-ui)] cursor-pointer"
                    >
                      Generează automată
                    </button>
                  </div>
                  <input
                    type="text"
                    value={adminNewPassword}
                    onChange={e => setAdminNewPassword(e.target.value)}
                    placeholder="Introdu o parolă nouă sau lasă gol"
                    className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] tabular-nums bg-[color:var(--paper-card)]"
                  />
                  {adminNewPassword.trim().length > 0 && (
                    <div className="mt-2.5 p-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px]">
                      <label className="block text-xs font-bold text-[color:var(--warn)] mb-1 font-[family-name:var(--font-ui)]">
                        Confirmare: parola ta de administrator
                      </label>
                      <input
                        type="password"
                        value={adminAuthPassword}
                        onChange={e => setAdminAuthPassword(e.target.value)}
                        placeholder="Introdu parola ta de admin pentru autorizare"
                        className="w-full px-3 py-1.5 border border-[color:var(--line)] rounded-[4px] text-xs text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Telefon</label>
                <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Rol</label>
                  <select value={role} onChange={e => setRole(e.target.value)} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm bg-[color:var(--paper-card)] text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] cursor-pointer">
                    <option value="member">Voluntar</option>
                    <option value="admin">Board</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Status</label>
                  <select value={status} onChange={e => setStatus(e.target.value)} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm bg-[color:var(--paper-card)] text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] cursor-pointer">
                    <option value="active">Activ</option>
                    <option value="passive">Pasiv</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Data Intrării</label>
                  <input type="date" value={joinDate} onChange={e => setJoinDate(e.target.value)} required className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)] cursor-pointer" />
                </div>
              </div>

              {role === 'admin' && (
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Funcție Board (ex: Secretar, Trezorier)</label>
                  <input type="text" value={boardPosition} onChange={e => setBoardPosition(e.target.value)} placeholder="Introdu funcția" required className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]" />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Ore de voluntariat</label>
                  <input type="number" min="0" value={hours} onChange={e => setHours(Number(e.target.value))} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] tabular-nums bg-[color:var(--paper-card)]" />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Prezențe</label>
                  <input type="number" min="0" value={presences} onChange={e => setPresences(Number(e.target.value))} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] tabular-nums bg-[color:var(--paper-card)]" />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Motivate</label>
                  <input type="number" min="0" value={excusedAbsences} onChange={e => setExcusedAbsences(Number(e.target.value))} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] tabular-nums bg-[color:var(--paper-card)]" />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Nemotivate</label>
                  <input type="number" min="0" value={unexcusedAbsences} onChange={e => setUnexcusedAbsences(Number(e.target.value))} className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:border-[color:var(--rotary-blue)] focus:outline-none font-[family-name:var(--font-ui)] tabular-nums bg-[color:var(--paper-card)]" />
                </div>
              </div>

              <div className="pt-2">
                <button type="submit" className="w-full py-2.5 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] font-bold text-xs transition-colors font-[family-name:var(--font-ui)] cursor-pointer">
                  Salvează Profilul
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* TAB 1: SINTEZĂ FINANCIARĂ */}
              {activeTab === 'finance' && (
                <div className="space-y-6">
                  {/* Stat Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Datorie */}
                    <div className={`p-4 sm:p-5 rounded-[4px] border flex flex-col justify-between h-32 ${
                      isClear 
                        ? 'bg-[color:var(--paper)] border-[color:var(--line)]' 
                        : 'bg-[color:var(--paper)] border-[color:var(--line)]'
                    }`}>
                      <div className="flex justify-between items-center">
                        <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Datorie totală</span>
                        {isClear ? <CheckCircle2 size={18} className="text-[color:var(--ok)]" /> : <AlertCircle size={18} className="text-[color:var(--bad)]" />}
                      </div>
                      <div>
                        <span className={`text-2xl sm:text-3xl font-semibold font-[family-name:var(--font-display)] tabular-nums ${isClear ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`}>
                          {debt} Lei
                        </span>
                        <span className="block text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">
                          {isClear ? 'La zi cu plățile' : `${unpaidBreakdown.length} ${unpaidBreakdown.length === 1 ? 'lună restantă' : 'luni restante'}`}
                        </span>
                      </div>
                    </div>

                    {/* Total Cotizații */}
                    <div className="p-4 sm:p-5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex flex-col justify-between h-32">
                      <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Cotizații achitate</span>
                      <div>
                        <span className="text-2xl sm:text-3xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">
                          {member.totalPaid || 0} Lei
                        </span>
                        <span className="block text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">
                          Total plătit în club
                        </span>
                      </div>
                    </div>

                    {/* Ultima Plată */}
                    <div className="p-4 sm:p-5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex flex-col justify-between h-32">
                      <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Ultima încasare</span>
                      <div>
                        {lastReceipt ? (
                          <>
                            <span className="text-2xl sm:text-3xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">
                              {lastReceipt.amount} Lei
                            </span>
                            <span className="block text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">
                              {lastReceipt.month} ({formatRomaniaDate(lastReceipt.date)})
                            </span>
                          </>
                        ) : (
                          <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Nicio plată înregistrată</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Restanțe Alert Banner */}
                  {!isClear && (
                    <div className="p-4 sm:p-5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h4 className="text-sm font-bold text-[color:var(--bad)] font-[family-name:var(--font-ui)]">Cotizații restante</h4>
                        <p className="text-xs sm:text-sm text-[color:var(--bad)] mt-1 font-[family-name:var(--font-ui)]">
                          Luna restantă: <span className="font-bold">{unpaidBreakdown[0]?.name || ''} {unpaidBreakdown[0]?.year || 2026}</span> ({unpaidBreakdown[0]?.fee || getFeeForMonth(unpaidBreakdown[0]?.year || 2026, (unpaidBreakdown[0]?.monthIndex || 1) - 1)} Lei)
                        </p>
                      </div>

                      {isAdmin && (
                        <button
                          onClick={() => setIsPaymentModalOpen(true)}
                          className="px-4 py-2 rounded-[4px] btn-civic-primary font-bold text-xs sm:text-sm transition-colors flex items-center gap-1.5 font-[family-name:var(--font-ui)] cursor-pointer"
                        >
                          <PlusCircle size={16} />
                          Încasează Cotizație
                        </button>
                      )}
                    </div>
                  )}

                  {/* 12-Month Matrix */}
                  <div className="p-4 sm:p-5 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm sm:text-base font-bold text-[color:var(--ink)] flex items-center gap-2 font-[family-name:var(--font-ui)]">
                        <CalendarIcon size={16} className="text-[color:var(--ink)]" />
                        Calendar Cotizații 2026
                      </h4>
                      <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Click pe lună restantă pentru încasare</span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                      {dynamicMonths.map((m) => {
                        const isPaid = m.status === 'Achitat';
                        const isUnpaid = m.status === 'Neachitat';

                        return (
                          <button
                            key={m.monthIndex}
                            disabled={!isUnpaid || !isAdmin}
                            onClick={() => setIsPaymentModalOpen(true)}
                            className={`p-3 rounded-[4px] border text-center transition-colors font-[family-name:var(--font-ui)] ${
                              isPaid 
                                ? 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ok)] cursor-default'
                                : isUnpaid
                                ? 'bg-[color:var(--paper)] hover:bg-[color:var(--line)] border-[color:var(--line)] text-[color:var(--bad)] font-bold cursor-pointer'
                                : 'bg-[color:var(--paper)] border-[color:var(--line)] text-[color:var(--ink-soft)] cursor-default'
                            }`}
                          >
                            <span className="text-sm block font-bold font-[family-name:var(--font-ui)]">{m.shortName}</span>
                            <span className="text-xs block mt-1 font-semibold font-[family-name:var(--font-ui)] tabular-nums">
                              {isPaid ? 'Achitat' : isUnpaid ? 'Restanță' : 'Viitor'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Istoric Chitanțe Table */}
                  <div className="p-4 sm:p-5 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm sm:text-base font-bold text-[color:var(--ink)] flex items-center gap-2 font-[family-name:var(--font-ui)]">
                        <FileText size={16} className="text-[color:var(--ink)]" />
                        Istoric Chitanțe Electronice
                      </h4>
                      <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">{validReceipts.length} înregistrate</span>
                    </div>

                    {loadingPayments ? (
                      <div className="text-center py-6 text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                        Se încarcă chitanțele...
                      </div>
                    ) : validReceipts.length > 0 ? (
                      <div className="overflow-x-auto border border-[color:var(--line)] rounded-[4px]">
                        <table className="w-full text-left text-sm text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                          <thead className="bg-[color:var(--paper)] text-[color:var(--ink)] font-bold border-b border-[color:var(--line)] font-[family-name:var(--font-ui)] text-xs">
                            <tr>
                              <th className="py-2.5 px-3.5">ID Chitanță</th>
                              <th className="py-2.5 px-3.5">Dată</th>
                              <th className="py-2.5 px-3.5">Lună</th>
                              <th className="py-2.5 px-3.5 text-right">Sumă</th>
                              <th className="py-2.5 px-3.5 text-right">Acțiuni</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[color:var(--line)] font-[family-name:var(--font-ui)] tabular-nums text-sm">
                            {validReceipts.map((r: any, idx: number) => {
                              const isLatest = idx === 0;
                              return (
                                <tr key={r.id} className="hover:bg-[color:var(--paper)] transition-colors">
                                  <td className="py-2.5 px-3.5 font-mono font-medium text-[color:var(--ink)]">{r.id}</td>
                                  <td className="py-2.5 px-3.5 text-[color:var(--ink-soft)]">{formatRomaniaDate(r.date)}</td>
                                  <td className="py-2.5 px-3.5 font-semibold text-[color:var(--ink)]">{r.month}</td>
                                  <td className="py-2.5 px-3.5 text-right font-bold text-[color:var(--ok)]">{r.amount} Lei</td>
                                  <td className="py-2.5 px-3.5 text-right font-[family-name:var(--font-ui)]">
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        onClick={() => setSelectedReceipt(r)}
                                        className="text-xs sm:text-sm font-bold text-[color:var(--ink)] underline hover:text-[color:var(--rotary-blue)] cursor-pointer"
                                      >
                                        Vezi
                                      </button>
                                      {isAdmin && isLatest && (
                                        <button
                                          onClick={() => setReceiptToRevert(r)}
                                          className="p-1 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] transition-colors cursor-pointer"
                                          title="Anulează Plata"
                                        >
                                          <RotateCcw size={14} />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="text-center py-6 text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                        Nicio chitanță înregistrată.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: ACTIVITATE & PREZENȚE */}
              {activeTab === 'activity' && (
                <div className="space-y-6 font-[family-name:var(--font-ui)]">

                  {/* Prezențe */}
                  <div className="p-4 sm:p-5 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm sm:text-base font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                        Prezențe Evenimente
                      </h4>
                      <span className="text-sm sm:text-base font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] tabular-nums">{rate}</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2.5 w-full bg-[color:var(--paper)] rounded-[4px] overflow-hidden border border-[color:var(--line)]">
                      <div
                        className="h-full bg-[color:var(--ink)] transition-all duration-150"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>

                    {/* Breakdown */}
                    <div className="grid grid-cols-3 gap-3 pt-2 text-center text-sm font-[family-name:var(--font-ui)]">
                      <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-[color:var(--ink-soft)] block font-bold text-xs font-[family-name:var(--font-ui)]">Prezențe</span>
                        <span className="text-xl sm:text-2xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">{member.role === 'admin' ? '—' : (member.presences || 0)}</span>
                      </div>
                      <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-[color:var(--ink-soft)] block font-bold text-xs font-[family-name:var(--font-ui)]">Motivate</span>
                        <span className="text-xl sm:text-2xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">{member.role === 'admin' ? '—' : (member.excusedAbsences || 0)}</span>
                      </div>
                      <div className="p-3 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-[color:var(--ink-soft)] block font-bold text-xs font-[family-name:var(--font-ui)]">Nemotivate</span>
                        <span className="text-xl sm:text-2xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">{member.role === 'admin' ? '—' : (member.unexcusedAbsences || 0)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Senioritate */}
                  <div className="p-4 sm:p-5 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] space-y-1.5">
                    <span className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">
                      Vechime În Club
                    </span>
                    <span className="text-xl sm:text-2xl font-semibold text-[color:var(--ink)] block font-[family-name:var(--font-display)] tabular-nums">
                      {(() => {
                        if (!member.joinDate) return 'N/A';
                        try {
                          const join = new Date(member.joinDate);
                          const now = new Date();
                          const diffDays = Math.ceil(Math.abs(now.getTime() - join.getTime()) / (1000 * 60 * 60 * 24));
                          return diffDays < 30 ? `${diffDays} Zile` : `${Math.floor(diffDays / 30)} Luni`;
                        } catch { return 'N/A'; }
                      })()}
                    </span>
                    <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">
                      Data intrării: {member.joinDate ? formatRomaniaDate(member.joinDate) : 'N/A'}
                    </span>
                  </div>
                </div>
              )}

              {/* TAB 3: PROFIL & CONTACT */}
              {activeTab === 'profile' && (
                <div className="space-y-6 font-[family-name:var(--font-ui)]">
                  <div className="p-4 sm:p-5 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] space-y-4">
                    <h4 className="text-sm sm:text-base font-bold text-[color:var(--ink)] pb-2 border-b border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                      Date de Contact
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div className="p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-xs font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">Telefon</span>
                        <span className="font-semibold text-[color:var(--ink)] flex items-center gap-2 mt-1 text-sm sm:text-base font-[family-name:var(--font-ui)] tabular-nums">
                          <Phone size={15} className="text-[color:var(--ink-soft)]" />
                          {member.phone || 'Nespecificat'}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-xs font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">Username</span>
                        <span className="font-mono font-semibold text-[color:var(--ink)] mt-1 block text-sm sm:text-base font-[family-name:var(--font-ui)] tabular-nums">
                          {member.username || '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] space-y-3 font-[family-name:var(--font-ui)]">
                    <h4 className="text-sm sm:text-base font-bold text-[color:var(--ink)] pb-2 border-b border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                      Detalii Organizaționale
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-xs font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">Rol</span>
                        <span className="font-semibold text-[color:var(--ink)] text-sm sm:text-base block mt-1 font-[family-name:var(--font-ui)]">{member.role === 'admin' ? 'Board Member' : 'Voluntar'}</span>
                      </div>
                      <div className="p-3.5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)]">
                        <span className="text-xs font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">Data Înregistrării</span>
                        <span className="font-semibold text-[color:var(--ink)] text-sm sm:text-base block mt-1 font-[family-name:var(--font-ui)] tabular-nums">{member.joinDate ? formatRomaniaDate(member.joinDate) : 'N/A'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. TAB ACHIEVEMENTS & MILESTONES */}
              {activeTab === 'achievements' && (() => {
                const hours = Number(member.stats?.hours ?? member.hours ?? (member.presences ? member.presences * 2 : 0));
                const { allMilestones: milestones, tier, unlockedCount } = computeMemberMilestones(member, memberKudosCount);

                return (
                  <div className="space-y-6 font-[family-name:var(--font-ui)]">
                    {/* Tier Banner */}
                    <div className={`p-5 sm:p-6 rounded-[4px] border flex items-center justify-between gap-4 ${tier.color}`}>
                      <div className="flex items-center gap-4">
                        <div className="text-4xl">{tier.icon}</div>
                        <div>
                          <span className="text-xs font-bold opacity-75 block font-[family-name:var(--font-ui)]">Nivel</span>
                          <h3 className="text-xl sm:text-2xl font-semibold tracking-tight font-[family-name:var(--font-display)]">{tier.title}</h3>
                          <p className="text-xs sm:text-sm opacity-90 mt-1 font-[family-name:var(--font-ui)]">{tier.desc}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-bold opacity-75 block font-[family-name:var(--font-ui)]">Ore Voluntariat</span>
                        <div className="text-3xl sm:text-4xl font-semibold font-[family-name:var(--font-display)] tabular-nums">{hours} <span className="text-sm font-normal">ore</span></div>
                      </div>
                    </div>

                    {/* Progress Overview Bar */}
                    <div className="p-4 sm:p-5 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] space-y-2.5">
                      <div className="flex justify-between items-center text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                        <span>Progres în pașaportul de voluntar</span>
                        <span className="font-[family-name:var(--font-ui)] tabular-nums">
                          {unlockedCount} din {milestones.length} deblocate ({milestones.length > 0 ? Math.round((unlockedCount / milestones.length) * 100) : 0}%)
                        </span>
                      </div>
                      <div className="w-full h-3 bg-[color:var(--line)] rounded-[1px] overflow-hidden">
                        <div 
                          className="h-full bg-[color:var(--ink)] transition-all duration-150 rounded-[1px]" 
                          style={{ width: `${milestones.length > 0 ? (unlockedCount / milestones.length) * 100 : 0}%` }}
                        />
                      </div>
                    </div>

                    {/* Milestones Grid */}
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] mb-3.5 font-[family-name:var(--font-ui)]">
                        Insigne și obiective
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {milestones.map(m => {
                          const pct = Math.round((m.current / m.target) * 100);
                          return (
                            <div
                              key={m.id}
                              className={`p-4 sm:p-5 rounded-[4px] border transition-colors ${
                                m.unlocked 
                                  ? 'bg-[color:var(--paper-card)] border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] shadow-xs' 
                                  : 'bg-[color:var(--paper)] border-dashed border-[color:var(--line)] opacity-70'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2.5 mb-2.5">
                                <div className="flex items-center gap-3">
                                  <span className="text-3xl">{m.icon}</span>
                                  <div>
                                    <h5 className="text-sm sm:text-base font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{m.title}</h5>
                                    <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] mt-0.5">{m.desc}</p>
                                  </div>
                                </div>
                                <span className={`px-2.5 py-1 rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] shrink-0 ${
                                  m.unlocked ? 'bg-[color:var(--paper)] text-[color:var(--ok)]' : 'bg-[color:var(--line)] text-[color:var(--ink-soft)]'
                                }`}>
                                  {m.unlocked ? 'Obținut' : `${pct}%`}
                                </span>
                              </div>

                              <div className="mt-3.5 space-y-1.5">
                                <div className="w-full h-2 bg-[color:var(--line)] rounded-[1px] overflow-hidden">
                                  <div 
                                    className={`h-full transition-all rounded-[1px] ${m.unlocked ? 'bg-[color:var(--ok)]' : 'bg-[color:var(--ink-soft)]'}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="text-xs text-right font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                                  {m.current} / {m.target} {m.unit || ''}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Registered Milestones */}
                    <div className="pt-6 border-t border-[color:var(--line)] space-y-4 font-[family-name:var(--font-ui)]">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs sm:text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] flex items-center gap-2">
                          <Sparkles size={16} className="text-[color:var(--warn)]" />
                          Realizări adăugate de Board ({customMilestones.length})
                        </h4>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setShowAddMilestone(!showAddMilestone)}
                            className="px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] hover:opacity-90 transition-colors flex items-center gap-1.5 font-[family-name:var(--font-ui)] cursor-pointer"
                          >
                            <PlusCircle size={14} />
                            Adaugă realizare
                          </button>
                        )}
                      </div>

                      {showAddMilestone && isAdmin && (
                        <div className="p-4 sm:p-5 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] space-y-3.5 font-[family-name:var(--font-ui)]">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Titlu</label>
                              <input
                                type="text"
                                placeholder="ex: Coordonator Campanie Ecologizare"
                                value={newMilestoneTitle}
                                onChange={e => setNewMilestoneTitle(e.target.value)}
                                className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none bg-[color:var(--paper-card)] font-[family-name:var(--font-ui)]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Insignă</label>
                              <input
                                type="text"
                                placeholder="ex: RECORD DE VITEZĂ, AMBASADOR"
                                value={newMilestoneBadge}
                                onChange={e => setNewMilestoneBadge(e.target.value)}
                                className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none bg-[color:var(--paper-card)] font-[family-name:var(--font-ui)]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs sm:text-sm font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Descriere Detaliată</label>
                            <input
                              type="text"
                              placeholder="ex: A organizat campania de strângere fonduri pentru comunitate."
                              value={newMilestoneDesc}
                              onChange={e => setNewMilestoneDesc(e.target.value)}
                              className="w-full px-3.5 py-2 border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none bg-[color:var(--paper-card)] font-[family-name:var(--font-ui)]"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex items-center gap-2 text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                              <span>Iconiță:</span>
                              {['🏆', '👑', '🚀', '🔥', '⚡', '🌟', '🎯'].map(ico => (
                                <button
                                  key={ico}
                                  type="button"
                                  onClick={() => setNewMilestoneIcon(ico)}
                                  className={`p-1.5 rounded-[4px] text-base cursor-pointer ${newMilestoneIcon === ico ? 'bg-[color:var(--paper)] border border-[color:var(--warn)] font-bold' : 'hover:bg-[color:var(--line)]'}`}
                                >
                                  {ico}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!newMilestoneTitle.trim()) return toast.error('Introdu un titlu.');
                                const item = {
                                  id: `ms_${Date.now()}`,
                                  title: newMilestoneTitle.trim(),
                                  desc: newMilestoneDesc.trim(),
                                  badge: newMilestoneBadge.trim() || 'RECORD VALIDAT',
                                  icon: newMilestoneIcon,
                                  date: new Date().toISOString()
                                };
                                const updated = [...customMilestones, item];
                                setCustomMilestones(updated);
                                setNewMilestoneTitle('');
                                setNewMilestoneDesc('');
                                setNewMilestoneBadge('');
                                setShowAddMilestone(false);

                                try {
                                  const profileFields = {
                                    customMilestones: updated,
                                    stats: { ...(member.stats || {}), customMilestones: updated }
                                  };
                                  await updateMemberFields(member.id, profileFields);
                                  onUpdateMember({ ...member, ...profileFields });
                                  toast.success('Realizarea a fost înregistrată.');
                                } catch (err) {
                                  toast.error('Eroare la salvarea milestone-ului.');
                                }
                              }}
                              className="px-4 py-2 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] font-bold text-xs sm:text-sm transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                            >
                              Salvează Milestone
                            </button>
                          </div>
                        </div>
                      )}

                      {customMilestones.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {customMilestones.map((cm: any) => (
                            <div key={cm.id} className="p-4 sm:p-5 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] flex items-start justify-between gap-3 shadow-xs font-[family-name:var(--font-ui)]">
                              <div className="flex items-start gap-3">
                                <span className="text-2xl sm:text-3xl">{cm.icon || '🏆'}</span>
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h5 className="text-sm sm:text-base font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{cm.title}</h5>
                                    <span className="px-2 py-0.5 rounded-[4px] text-xs font-bold bg-[color:var(--paper)] text-[color:var(--warn)] font-[family-name:var(--font-ui)]">
                                      {cm.badge}
                                    </span>
                                  </div>
                                  <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">{cm.desc}</p>
                                  <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums block mt-1.5">
                                    Acordat: {formatRomaniaDate(cm.date)}
                                  </span>
                                </div>
                              </div>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const filtered = customMilestones.filter((m: any) => m.id !== cm.id);
                                    setCustomMilestones(filtered);
                                    try {
                                      const profileFields = {
                                        customMilestones: filtered,
                                        stats: { ...(member.stats || {}), customMilestones: filtered }
                                      };
                                      await updateMemberFields(member.id, profileFields);
                                      onUpdateMember({ ...member, ...profileFields });
                                      toast.success('Milestone șters.');
                                    } catch (e) {
                                      toast.error('Eroare la ștergerea milestone-ului.');
                                    }
                                  }}
                                  className="text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] p-1 cursor-pointer"
                                  title="Șterge acest milestone"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] italic">Niciun milestone personalizat înregistrat.</p>
                      )}
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </motion.div>

      {/* Payment Modal */}
      <AnimatePresence>
        {isPaymentModalOpen && (
          <PaymentModal
            memberId={member.id}
            memberName={member.name}
            totalPaid={member.totalPaid || 0}
            joinDateStr={member.joinDate}
            currentUserObj={currentUserObj}
            onClose={() => setIsPaymentModalOpen(false)}
            onSuccess={(newTotalPaid, newStatus) => {
              setIsPaymentModalOpen(false);
              onUpdateMember({ ...member, totalPaid: newTotalPaid, status: newStatus });
              loadPayments();
            }}
          />
        )}
      </AnimatePresence>

      {/* Receipt View Modal */}
      <AnimatePresence>
        {selectedReceipt && (
          <div className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain p-2.5 sm:p-4 flex min-h-full items-center justify-center bg-[#101D34]/60 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="relative w-full max-w-md max-h-[calc(100dvh-1.5rem)] sm:max-h-[88vh] overflow-y-auto overscroll-contain bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-5 sm:p-6 z-[201] text-[color:var(--ink)] space-y-4 font-[family-name:var(--font-ui)] my-auto touch-pan-y scrollbar-thin"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="flex justify-between items-start pb-3 border-b border-[color:var(--line)]">
                <div>
                  <h3 className="font-semibold text-lg text-[color:var(--ink)] font-[family-name:var(--font-display)]">Chitanță electronică</h3>
                  <p className="text-xs text-[color:var(--ink-soft)] font-mono mt-0.5 font-[family-name:var(--font-ui)] tabular-nums">{selectedReceipt.id}</p>
                </div>
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="p-1.5 rounded-[4px] hover:bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2.5 text-sm font-[family-name:var(--font-ui)]">
                <div className="flex justify-between py-1.5 border-b border-[color:var(--line)]">
                  <span className="text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] font-bold text-xs">Status:</span>
                  <span className="font-bold text-[color:var(--ok)] font-[family-name:var(--font-ui)] tabular-nums">Validă</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[color:var(--line)]">
                  <span className="text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] font-bold text-xs">Data încasării:</span>
                  <span className="font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)] tabular-nums">{formatRomaniaDate(selectedReceipt.date)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[color:var(--line)]">
                  <span className="text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] font-bold text-xs">Lună acoperită:</span>
                  <span className="font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)] tabular-nums">{selectedReceipt.month}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[color:var(--line)]">
                  <span className="text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] font-bold text-xs">Membru:</span>
                  <span className="font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{selectedReceipt.memberName}</span>
                </div>
                <div className="flex justify-between py-2.5 text-base font-bold">
                  <span className="text-[color:var(--ink)] font-[family-name:var(--font-ui)]">Sumă Încasată:</span>
                  <span className="text-[color:var(--ok)] font-mono font-[family-name:var(--font-ui)] tabular-nums text-lg">{selectedReceipt.amount} Lei</span>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">Semnătură Membru</span>
                  <div className="bg-[color:var(--paper)] rounded-[4px] p-2 h-24 flex items-center justify-center border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
                    {selectedReceipt.memberSignature ? (
                      <img src={selectedReceipt.memberSignature} alt="Semnătură membru" className="max-h-full max-w-full object-contain" />
                    ) : <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">-</span>}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[color:var(--ink-soft)] block font-[family-name:var(--font-ui)]">Semnătură Trezorier</span>
                  <div className="bg-[color:var(--paper)] rounded-[4px] p-2 h-24 flex items-center justify-center border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
                    {selectedReceipt.treasurerSignature ? (
                      <img src={selectedReceipt.treasurerSignature} alt="Semnătură trezorier" className="max-h-full max-w-full object-contain" />
                    ) : <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">-</span>}
                  </div>
                </div>
              </div>

              <button 
                onClick={() => setSelectedReceipt(null)}
                className="w-full py-2.5 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
              >
                Închide
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      {/* Revert Payment Modal */}
      <AnimatePresence>
        {receiptToRevert && (
          <div className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain p-2.5 sm:p-4 flex min-h-full items-center justify-center bg-[#101D34]/60 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="relative w-full max-w-sm max-h-[calc(100dvh-1.5rem)] sm:max-h-[88vh] overflow-y-auto bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-5 sm:p-6 z-[201] text-[color:var(--ink)] space-y-4 font-[family-name:var(--font-ui)] my-auto touch-pan-y"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="flex items-center gap-2.5 text-[color:var(--bad)]">
                <AlertCircle size={22} />
                <h3 className="font-semibold text-lg text-[color:var(--ink)] font-[family-name:var(--font-display)]">Anulezi plata?</h3>
              </div>

              <p className="text-sm text-[color:var(--ink-soft)] leading-relaxed font-[family-name:var(--font-ui)]">
                Sigur doriți să anulați chitanța <span className="font-mono font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)] tabular-nums">{receiptToRevert.id}</span> ({receiptToRevert.amount} Lei)?
                Luna stinsă va deveni din nou neachitată.
              </p>

              <div className="flex gap-3 pt-2 font-[family-name:var(--font-ui)]">
                <button
                  onClick={() => setReceiptToRevert(null)}
                  className="flex-1 py-2.5 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                >
                  Anulează
                </button>
                <button
                  onClick={handleConfirmRevert}
                  className="flex-1 py-2.5 btn-civic-danger text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                >
                  Confirmă Anularea
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Member Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#101D34]/60 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="relative w-full max-w-sm bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-6 z-[201] text-[color:var(--ink)] space-y-4 font-[family-name:var(--font-ui)]"
            >
              <div className="flex items-center gap-2.5 text-[color:var(--bad)]">
                <AlertCircle size={24} />
                <h3 className="font-semibold text-lg text-[color:var(--ink)] font-[family-name:var(--font-display)]">Ștergi membrul?</h3>
              </div>

              <p className="text-sm text-[color:var(--ink-soft)] leading-relaxed font-[family-name:var(--font-ui)]">
                Ești sigur că dorești să ștergi definitiv membrul <strong className="text-[color:var(--ink)] font-bold">{member.name}</strong>? Această acțiune va elimina contul și înregistrările sale și este ireversibilă.
              </p>

              <div className="flex gap-3 pt-2 font-[family-name:var(--font-ui)]">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 py-2.5 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                >
                  Anulează
                </button>
                <button
                  onClick={handleDeleteMember}
                  disabled={isDeletingMember}
                  className="flex-1 py-2.5 btn-civic-danger text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                >
                  {isDeletingMember ? 'Se șterge...' : 'Șterge Definitiv'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
}
