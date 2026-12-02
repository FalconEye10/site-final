import { useState, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  UserPlus, Search, Filter, Edit2, Trash2, Star, 
  FileSpreadsheet, X, LayoutGrid, Table as TableIcon, ChevronRight, RotateCcw, ChevronDown, AlertCircle
} from 'lucide-react';

import { MemberDrawer } from '../../members/MemberDrawer';
import { AnimatedCounter } from '../../ui/AnimatedCounter';
import { calculateDebt, calculateQualification } from '../../../utils/finance';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { downloadXlsx } from '../../../utils/xlsx';
import { deleteMemberFromDB, logScoreAudit, isSystemAccount } from '../../../utils/supabaseService';
import { formatRomaniaDate, getRomaniaTodayString } from '../../../utils/romaniaTime';
import { toast } from '../../ui/Toast';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import { normalizeDiacritics } from '../../../utils/text';

// Culoarea ratei de prezență, după calificativul calculat în utils/finance.
const QUAL_TONE: Record<string, { text: string; bar: string }> = {
  Maxim: { text: 'text-[color:var(--rotary-blue)]', bar: 'bg-[color:var(--rotary-blue)]' },
  Excelent: { text: 'text-[color:var(--ok)]', bar: 'bg-[color:var(--ok)]' },
  'Foarte Bine': { text: 'text-[color:var(--ok)]', bar: 'bg-[color:var(--ok)]' },
  'Satisfăcător': { text: 'text-[color:var(--warn)]', bar: 'bg-[color:var(--warn)]' },
  Critic: { text: 'text-[color:var(--bad)]', bar: 'bg-[color:var(--bad)]' },
};
const qualTone = (q: string) => QUAL_TONE[q] || { text: 'text-[color:var(--ink-soft)]', bar: 'bg-[color:var(--ink-soft)]' };

interface MembersViewProps {
  members: any[];
  onUpdateMember: (updatedMember: any) => void;
  onMemberDeleted?: (deletedMemberId: string) => void;
  isAdmin: boolean;
  onAddMemberClick: () => void;
  initialSearchTerm?: string;
  initialSelectedMemberId?: string;
  currentUserObj?: any;
}

export function MembersView({
  members,
  onUpdateMember,
  onMemberDeleted,
  isAdmin,
  onAddMemberClick,
  initialSearchTerm,
  initialSelectedMemberId,
  currentUserObj
}: MembersViewProps) {
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm || '');
  const [selectedRole, setSelectedRole] = useState('Toți');
  const [selectedStatus, setSelectedStatus] = useState('Toți');
  const [selectedDebtFilter, setSelectedDebtFilter] = useState('Toți'); // 'Toți', 'Restanțieri', 'La Zi'
  const [sortOrder, setSortOrder] = useState('Implicit'); // 'Implicit', 'Datorie'
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  
  const [selectedMember, setSelectedMember] = useState<any | null>(
    initialSelectedMemberId ? members.find(m => m.id === initialSelectedMemberId) || null : null
  );

  const [memberToDelete, setMemberToDelete] = useState<any | null>(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);

  useBodyScrollLock(!!memberToDelete || !!selectedMember);

  const handleConfirmDelete = async () => {
    if (!memberToDelete) return;
    setIsDeletingMember(true);
    try {
      const adminName = currentUserObj?.name || currentUserObj?.username || 'Admin';
      const adminUsername = currentUserObj?.username;

      await logScoreAudit({
        adminId: currentUserObj?.id,
        adminName,
        adminUsername,
        targetMemberId: memberToDelete.id,
        targetMemberName: memberToDelete.name,
        action: 'MEMBER_DELETE',
        reason: `ȘTERGERE MEMBRU: Definitiv din baza de date ${memberToDelete.name} (ID: ${memberToDelete.id})`
      });

      await deleteMemberFromDB(memberToDelete.id);
      toast.success(`Membrul ${memberToDelete.name} a fost șters cu succes.`);
      onMemberDeleted?.(memberToDelete.id);
      if (selectedMember?.id === memberToDelete.id) {
        setSelectedMember(null);
      }
      setMemberToDelete(null);
    } catch (err) {
      console.error(err);
      toast.error('Eroare la ștergerea membrului.');
    } finally {
      setIsDeletingMember(false);
    }
  };

  // Deep-link resolution for initial member drawer
  const resolvedInitialMember = useRef(false);
  useEffect(() => {
    if (resolvedInitialMember.current || !initialSelectedMemberId) return;
    const found = members.find(m => m.id === initialSelectedMemberId);
    if (found) {
      setSelectedMember(found);
      resolvedInitialMember.current = true;
    }
  }, [members, initialSelectedMemberId]);

  const handleUpdateMember = (updatedMember: any) => {
    onUpdateMember(updatedMember);
    setSelectedMember(updatedMember);
  };

  // Count active non-default filters
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedRole !== 'Toți') count++;
    if (selectedStatus !== 'Toți') count++;
    if (selectedDebtFilter !== 'Toți') count++;
    if (sortOrder !== 'Implicit') count++;
    return count;
  }, [selectedRole, selectedStatus, selectedDebtFilter, sortOrder]);

  const handleResetFilters = () => {
    setSelectedRole('Toți');
    setSelectedStatus('Toți');
    setSelectedDebtFilter('Toți');
    setSortOrder('Implicit');
    setSearchTerm('');
  };

  // Filters & Sorting logic (Excludes technical system accounts)
  const processedMembers = useMemo(() => {
    const q = normalizeDiacritics(searchTerm);
    const mapped = members
      .filter(m => !isSystemAccount(m))
      .map(m => ({
        ...m,
        debt: calculateDebt(m.joinDate, m.totalPaid || 0)
      }));

    const filtered = mapped.filter(m => {
      const mName = m.name || '';
      const mEmail = m.email || '';
      const rawRole = (m.role || '').toLowerCase();
      const rawStatus = (m.status || 'active').toLowerCase();
      
      const isBoardMember = rawRole === 'admin' || (m.boardPosition && m.boardPosition.trim().length > 0);
      const mRole = isBoardMember ? 'Board' : 'Voluntar';

      const matchesSearch = !q || 
                            normalizeDiacritics(mName).includes(q) || 
                            normalizeDiacritics(mEmail).includes(q) ||
                            normalizeDiacritics(m.nickname || '').includes(q) ||
                            normalizeDiacritics(m.username || '').includes(q) ||
                            normalizeDiacritics(m.phone || '').includes(q);

      const matchesRole = selectedRole === 'Toți' || mRole === selectedRole;
      
      // Status Activitate: 'ACTIV' = toți voluntarii activi (inclusiv restanțieri), 'PASIV' = doar cei pasivi
      const isPassive = rawStatus === 'passive' || rawStatus === 'pasiv';
      const isActive = !isPassive;

      let matchesStatus = true;
      if (selectedStatus === 'ACTIV') {
        matchesStatus = isActive;
      } else if (selectedStatus === 'PASIV') {
        matchesStatus = isPassive;
      }
      
      // Balanță Cotizații: 'Restanțieri' = datorie > 0, 'La Zi' = datorie === 0
      let matchesDebt = true;
      if (selectedDebtFilter === 'Restanțieri') matchesDebt = m.debt > 0;
      if (selectedDebtFilter === 'La Zi') matchesDebt = m.debt === 0;

      return matchesSearch && matchesRole && matchesStatus && matchesDebt;
    });

    if (sortOrder === 'Implicit') {
      filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else if (sortOrder === 'Datorie') {
      filtered.sort((a, b) => {
        if (b.debt !== a.debt) return b.debt - a.debt;
        return (a.name || '').localeCompare(b.name || '');
      });
    }

    return filtered;
  }, [members, searchTerm, selectedRole, selectedStatus, selectedDebtFilter, sortOrder]);

  const { totalMembri, membriActivi, membriNoi, rataRetentie } = useMemo(() => {
    const validMembers = members.filter(m => !isSystemAccount(m));
    const total = validMembers.length;
    const active = validMembers.filter(m => {
      const s = (m.status || '').toLowerCase();
      return s !== 'passive' && s !== 'pasiv';
    }).length;
    
    const now = new Date();
    const newMembers = validMembers.filter(m => {
      if (!m.joinDate) return false;
      const d = new Date(m.joinDate);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;

    const passiveCount = validMembers.filter(m => {
      const s = (m.status || '').toLowerCase();
      return s === 'passive' || s === 'pasiv';
    }).length;
    const retention = total > 0 ? Math.round(((total - passiveCount) / total) * 100) : 100;

    return { totalMembri: total, membriActivi: active, membriNoi: newMembers, rataRetentie: retention };
  }, [members]);

  const handleExportExcel = () => {
    const validMembers = members.filter(m => !isSystemAccount(m));
    const rows = validMembers.map(m => {
      const debt = calculateDebt(m.joinDate, m.totalPaid || 0);
      const qual = calculateQualification(m.presences || 0, m.excusedAbsences || 0, m.unexcusedAbsences || 0, m.status, m.role);
      return [
        m.id || '',
        m.name || '',
        m.username || '',
        m.role === 'admin' ? 'Board' : 'Voluntar',
        m.boardPosition || '—',
        m.email || '',
        m.phone || '',
        m.joinDate || '',
        m.attendanceRate || qual.rate || '100%',
        Number(m.totalPaid || 0),
        debt,
        m.status || 'activ',
        m.qualification || qual.qualification
      ];
    });

    const totalDatorii = validMembers.reduce((acc, m) => acc + (m.debt ?? calculateDebt(m.joinDate, m.totalPaid || 0)), 0);
    const totalIncasat = validMembers.reduce((acc, m) => acc + Number(m.totalPaid || 0), 0);

    const sheets = [
      {
        name: 'Evidență Membri & Cotizații',
        header: [
          'ID',
          'Nume și Prenume',
          'Username',
          'Rol',
          'Funcție Board',
          'Email',
          'Telefon',
          'Data Înscrierii',
          'Rată Prezență',
          'Total Plătit (RON)',
          'Datorie Curentă (RON)',
          'Status Cont',
          'Calificare'
        ],
        widths: [10, 26, 20, 14, 20, 28, 16, 16, 15, 18, 20, 14, 16],
        rows
      },
      {
        name: 'Sumar Executiv Club',
        header: ['Indicator', 'Valoare'],
        widths: [32, 22],
        rows: [
          ['Total Membri Înregistrați', members.length],
          ['Membri Activi', membriActivi],
          ['Total Încasări Cotizații (RON)', totalIncasat],
          ['Total Restanțe de Încasat (RON)', totalDatorii],
          ['Rată Retenție', `${rataRetentie}%`],
          ['Data Generării', formatRomaniaDate(new Date())]
        ]
      }
    ];

    downloadXlsx(`Raport_Membri_Interact_Camena_${getRomaniaTodayString()}.xlsx`, sheets);
  };

  return (
    <div className="space-y-6 md:space-y-8 font-[family-name:var(--font-ui)]">
      {/* 1. Header & Statistici (Compact 2x2 on mobile, 4 columns on lg) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 font-[family-name:var(--font-ui)]">
        {[
          { label: 'Total membri', numValue: totalMembri, suffix: '' },
          { label: 'Membri activi', numValue: membriActivi, suffix: '' },
          { label: 'Membri noi', numValue: membriNoi, suffix: '' },
          { label: 'Rată de retenție', numValue: rataRetentie, suffix: '%' }
        ].map((stat, i) => (
          <div key={i} className="p-4 sm:p-5 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] shadow-xs">
            <span className="block text-xs sm:text-sm font-semibold text-[color:var(--ink-soft)] truncate font-[family-name:var(--font-ui)]">{stat.label}</span>
            <div className="mt-1 text-3xl sm:text-4xl md:text-5xl font-semibold text-[color:var(--ink)] tracking-tight font-[family-name:var(--font-display)] tabular-nums">
              <AnimatedCounter value={stat.numValue} suffix={stat.suffix} />
            </div>
          </div>
        ))}
      </div>

      {/* 2. Toolbar Adaptiv & Filtre (Design Curat & Responsive) */}
      <div className="rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] p-4 sm:p-5 shadow-xs space-y-4 font-[family-name:var(--font-ui)]">
        
        {/* Row 1: Search + View Toggles + Action Buttons */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          
          {/* Căutare Principală */}
          <div className="relative group flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)] group-focus-within:text-[color:var(--ink)] transition-colors" size={18} />
            <input 
              type="text" 
              placeholder="Caută după nume, poreclă, utilizator, telefon sau email" 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-24 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus:bg-[color:var(--paper-card)] transition-all font-[family-name:var(--font-ui)]"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="p-1 text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] cursor-pointer"
                  title="Șterge căutarea"
                >
                  <X size={15} />
                </button>
              )}
              <span className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums hidden sm:inline">
                {processedMembers.length} {processedMembers.length === 1 ? 'membru' : 'membri'}
              </span>
            </div>
          </div>

          {/* Action Group: View Toggle + Filter Toggle (on small screens) + Export + New Member */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-between lg:justify-end font-[family-name:var(--font-ui)]">
            
            {/* View Mode Toggle (Tabel vs Carduri) */}
            <div className="flex items-center bg-[color:var(--paper)] p-0.5 rounded-[4px] border border-[color:var(--line)] shrink-0">
              <button
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-[4px] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'table' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
                title="Vizualizare tabel"
              >
                <TableIcon size={15} />
                <span className="hidden sm:inline">Tabel</span>
              </button>
              <button
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1.5 rounded-[4px] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'cards' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
                title="Vizualizare carduri"
              >
                <LayoutGrid size={15} />
                <span className="hidden sm:inline">Carduri</span>
              </button>
            </div>

            {/* Mobile / Tablet Filter Toggle Button */}
            <button
              onClick={() => setIsMobileFilterOpen(!isMobileFilterOpen)}
              className={`lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                activeFiltersCount > 0 || isMobileFilterOpen
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] border-[color:var(--ink)]'
                  : 'bg-[color:var(--paper)] text-[color:var(--ink)] border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] hover:bg-[color:var(--line)]'
              }`}
            >
              <Filter size={14} />
              <span>Filtre</span>
              {activeFiltersCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[color:var(--paper-card)] text-[color:var(--ink)] text-[10px] flex items-center justify-center font-bold font-[family-name:var(--font-ui)] tabular-nums">
                  {activeFiltersCount}
                </span>
              )}
              <ChevronDown size={13} className={`transition-transform duration-200 ${isMobileFilterOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Export Excel Button */}
            {isAdmin && (
              <button 
                onClick={handleExportExcel}
                className="px-3 py-1.5 text-xs font-bold text-[color:var(--ok)] bg-[color:var(--paper)] hover:bg-[color:var(--line)] border border-[color:var(--line)] rounded-[4px] transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer shrink-0"
                title="Descarcă foaie de calcul Excel cu toți membrii"
              >
                <FileSpreadsheet size={14} className="text-[color:var(--ok)] shrink-0" />
                <span className="hidden sm:inline">Exportă</span>
              </button>
            )}

            {/* Add Member Button */}
            {isAdmin && (
              <button 
                onClick={onAddMemberClick}
                className="btn-civic-primary px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer shrink-0"
              >
                <UserPlus size={14} className="shrink-0" />
                <span>Membru nou</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Filter Controls & Sort Options (Responsive Grid) */}
        <div className={`${isMobileFilterOpen ? 'block' : 'hidden lg:block'} pt-3 border-t border-[color:var(--line)]`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-[family-name:var(--font-ui)]">
            
            {/* Filter 1: Rol */}
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[color:var(--ink-soft)]">
                Rol
              </label>
              <select 
                value={selectedRole}
                onChange={e => {
                  setSelectedRole(e.target.value);
                  if (e.target.value === 'Board') {
                    setSelectedStatus('Toți');
                  }
                }}
                className="w-full px-3 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
              >
                <option value="Toți">Toate rolurile</option>
                <option value="Board">Doar Board</option>
                <option value="Voluntar">Doar voluntari</option>
              </select>
            </div>

            {/* Filter 2: Status */}
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[color:var(--ink-soft)]">
                Status
              </label>
              <select 
                value={selectedStatus}
                onChange={e => setSelectedStatus(e.target.value)}
                disabled={selectedRole === 'Board'}
                className="w-full px-3 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="Toți">Orice status</option>
                <option value="ACTIV">Doar activi</option>
                <option value="PASIV">Doar pasivi</option>
              </select>
            </div>

            {/* Filter 3: Balanță / Cotizații */}
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[color:var(--ink-soft)]">
                Cotizații
              </label>
              <select 
                value={selectedDebtFilter}
                onChange={e => setSelectedDebtFilter(e.target.value)}
                className="w-full px-3 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
              >
                <option value="Toți">Orice situație</option>
                <option value="Restanțieri">Restanțieri</option>
                <option value="La Zi">La zi (0 RON restanță)</option>
              </select>
            </div>

            {/* Filter 4: Sortare & Reset */}
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="block text-[11px] font-bold text-[color:var(--ink-soft)]">
                  Ordonare
                </label>
                {activeFiltersCount > 0 && (
                  <button
                    onClick={handleResetFilters}
                    className="text-[11px] font-bold text-[color:var(--bad)] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw size={12} /> Resetează ({activeFiltersCount})
                  </button>
                )}
              </div>
              <select 
                value={sortOrder}
                onChange={e => setSortOrder(e.target.value)}
                className="w-full px-3 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
              >
                <option value="Implicit">Nume, A-Z</option>
                <option value="Datorie">Datorie, descrescător</option>
              </select>
            </div>

          </div>
        </div>

        {/* Row 3: Quick Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2 border-t border-[color:var(--line)] max-w-full font-[family-name:var(--font-ui)]">
          <span className="text-xs font-bold text-[color:var(--ink-soft)] shrink-0 mr-1">
            Filtre rapide
          </span>
          {[
            { label: `Toți (${totalMembri})`, active: selectedRole === 'Toți' && selectedDebtFilter === 'Toți' && selectedStatus === 'Toți', onClick: () => { setSelectedRole('Toți'); setSelectedDebtFilter('Toți'); setSelectedStatus('Toți'); } },
            { label: 'Board', active: selectedRole === 'Board', onClick: () => { setSelectedRole('Board'); setSelectedStatus('Toți'); } },
            { label: 'Voluntari', active: selectedRole === 'Voluntar', onClick: () => setSelectedRole('Voluntar') },
            { label: 'Restanțieri', active: selectedDebtFilter === 'Restanțieri', onClick: () => setSelectedDebtFilter('Restanțieri') },
            { label: 'La zi', active: selectedDebtFilter === 'La Zi', onClick: () => setSelectedDebtFilter('La Zi') },
            { label: 'Activi', active: selectedStatus === 'ACTIV', onClick: () => { setSelectedRole('Toți'); setSelectedStatus('ACTIV'); } },
            { label: 'Pasivi', active: selectedStatus === 'PASIV', onClick: () => { setSelectedRole('Toți'); setSelectedStatus('PASIV'); } },
          ].map((chip, idx) => (
            <button
              key={idx}
              onClick={chip.onClick}
              className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                chip.active
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                  : 'bg-[color:var(--paper)] text-[color:var(--ink)] border border-[color:var(--line)] hover:bg-[color:var(--line)]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

      </div>

      {/* 3. Lista Membri: Card View (Ideal pe Mobil) sau Table View (Cu Scroll Orizontal Fluid) */}
      {viewMode === 'cards' ? (
        /* --- CARD VIEW --- */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 font-[family-name:var(--font-ui)]">
          {processedMembers.map((m) => {
            const debt = m.debt ?? calculateDebt(m.joinDate, m.totalPaid || 0);
            const isClear = debt === 0;
            const presences = m.presences || 0;
            const excused = m.excusedAbsences || 0;
            const unexcused = m.unexcusedAbsences || 0;
            const { rate, qualification, percentage } = calculateQualification(presences, excused, unexcused, m.status, m.role);
            const tone = qualTone(qualification);

            return (
              <div
                key={m.id}
                onClick={() => setSelectedMember(m)}
                className={`bg-[color:var(--paper-card)] rounded-[6px] border border-[color:var(--line)] p-4 sm:p-5 shadow-xs hover:border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] transition-colors cursor-pointer flex flex-col justify-between gap-3.5 relative ${
                  m.status === 'passive' ? 'opacity-75' : ''
                }`}
              >
                {/* Card Top: Avatar, Name, Badges */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative shrink-0">
                      {(m.avatar || m.photo_url || m.photoUrl) ? (
                        <img
                          src={m.avatar || m.photo_url || m.photoUrl}
                          alt={m.name}
                          loading="lazy"
                          className="w-12 h-12 rounded-[4px] object-cover border border-[color:var(--line)] shadow-xs"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] flex items-center justify-center font-bold text-base shadow-xs">
                          {m.name.split(' ').map((n: string) => n[0]).join('')}
                        </div>
                      )}
                      {isClear && (
                        <div className="absolute -bottom-1 -right-1 bg-[color:var(--paper-card)] rounded-[4px] shadow-xs p-0.5" title="La zi cu cotizațiile">
                          <Star className="fill-[color:var(--ok)] text-[color:var(--ok)]" size={13} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h4 className="font-semibold text-base sm:text-lg text-[color:var(--ink)] truncate font-[family-name:var(--font-display)]">{m.name}</h4>
                      {m.nickname && (
                        <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-medium truncate block font-[family-name:var(--font-ui)] tabular-nums">@{m.nickname}</span>
                      )}
                      <p className="mt-1 text-xs text-[color:var(--ink-soft)] flex items-center gap-1.5 flex-wrap font-[family-name:var(--font-ui)]">
                        <span className="font-semibold text-[color:var(--ink)]">
                          {m.role === 'admin' ? (m.boardPosition || 'Board') : 'Voluntar'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${m.status === 'passive' ? 'bg-[color:var(--warn)]' : 'bg-[color:var(--ok)]'}`} />
                          {m.status === 'passive' ? 'Pasiv' : 'Activ'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <ChevronRight size={18} className="text-[color:var(--ink-soft)] shrink-0 mt-1" />
                </div>

                {/* Card Middle: Attendance & Financial Balance */}
                <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-[color:var(--line)]">
                  <div className="bg-[color:var(--paper)] p-3 rounded-[4px] border border-[color:var(--line)]">
                    <span className="text-xs font-bold text-[color:var(--ink-soft)] block mb-0.5 font-[family-name:var(--font-ui)]">Prezență</span>
                    <div className="flex items-center justify-between">
                      <span className={`text-sm font-bold font-[family-name:var(--font-ui)] tabular-nums ${tone.text}`}>{rate}</span>
                      <span className="text-xs text-[color:var(--ink-soft)] font-semibold font-[family-name:var(--font-ui)] tabular-nums">{presences}P / {unexcused}A</span>
                    </div>
                    {m.status !== 'passive' && (
                      <div className="w-full h-1.5 bg-[color:var(--line)] rounded-[4px] overflow-hidden mt-1.5">
                        <div className={`h-full rounded-[2px] ${tone.bar}`} style={{ width: `${percentage}%` }} />
                      </div>
                    )}
                  </div>

                  <div className="bg-[color:var(--paper)] p-3 rounded-[4px] border border-[color:var(--line)]">
                    <span className="text-xs font-bold text-[color:var(--ink-soft)] block mb-0.5 font-[family-name:var(--font-ui)]">Cotizații</span>
                    <div className={`text-sm font-bold truncate font-[family-name:var(--font-ui)] tabular-nums ${isClear ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`}>
                      {isClear ? '0 RON' : `${debt} RON`}
                    </div>
                    <span className={`text-xs font-bold mt-0.5 inline-block font-[family-name:var(--font-ui)] ${isClear ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`}>
                      {isClear ? 'La zi' : 'Restanță'}
                    </span>
                  </div>
                </div>

                {/* Card Footer Actions */}
                {isAdmin && (
                  <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                    <button 
                      className="px-3 py-1 text-xs font-bold text-[color:var(--ink)] bg-[color:var(--paper)] hover:bg-[color:var(--line)] rounded-[4px] transition-colors flex items-center gap-1.5 cursor-pointer"
                      onClick={(e) => { e.stopPropagation(); setSelectedMember(m); }}
                    >
                      <Edit2 size={13} /> Editează
                    </button>
                    <button 
                      className="p-1.5 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] rounded-[4px] transition-colors cursor-pointer"
                      onClick={(e) => { e.stopPropagation(); setMemberToDelete(m); }}
                      title="Șterge membrul"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {processedMembers.length === 0 && (
            <div className="col-span-full p-10 text-center text-[color:var(--ink-soft)] font-semibold bg-[color:var(--paper-card)] rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
              Nu a fost găsit niciun membru conform filtrelor selectate.
            </div>
          )}
        </div>
      ) : (
        /* --- TABLE VIEW (Scroll Orizontal Fluid & Min-Width) --- */
        <div className="rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] p-3 sm:p-5 shadow-xs font-[family-name:var(--font-ui)] overflow-hidden">
          
          {/* Subtle Mobile Scroll Cue */}
          <div className="md:hidden flex items-center justify-between px-3 py-1.5 mb-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-xs font-semibold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
            <span>Glisează orizontal pentru toate coloanele</span>
            <span className="text-xs bg-[color:var(--line)] text-[color:var(--ink)] px-1.5 py-0.5 rounded-[4px] font-[family-name:var(--font-ui)] tabular-nums font-bold">6 coloane</span>
          </div>

          <div className="overflow-x-auto touch-pan-x w-full -webkit-overflow-scrolling-touch scrollbar-thin">
            <Table className="min-w-[800px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="font-bold text-xs sm:text-sm text-[color:var(--ink)] min-w-[220px] font-[family-name:var(--font-ui)] uppercase tracking-wide">Membru</TableHead>
                  <TableHead className="font-bold text-xs sm:text-sm text-[color:var(--ink)] min-w-[140px] font-[family-name:var(--font-ui)] uppercase tracking-wide">Rată Prezență</TableHead>
                  <TableHead className="font-bold text-xs sm:text-sm text-[color:var(--ink)] min-w-[120px] font-[family-name:var(--font-ui)] uppercase tracking-wide">Rol</TableHead>
                  <TableHead className="font-bold text-xs sm:text-sm text-[color:var(--ink)] min-w-[140px] font-[family-name:var(--font-ui)] uppercase tracking-wide">Status</TableHead>
                  <TableHead className="font-bold text-xs sm:text-sm text-[color:var(--ink)] min-w-[150px] font-[family-name:var(--font-ui)] uppercase tracking-wide">Balanță</TableHead>
                  <TableHead className="font-bold text-xs sm:text-sm text-[color:var(--ink)] text-right min-w-[110px] font-[family-name:var(--font-ui)] uppercase tracking-wide">Acțiuni</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {processedMembers.map((m) => {
                  const debt = m.debt ?? calculateDebt(m.joinDate, m.totalPaid || 0);
                  const isClear = debt === 0;

                  return (
                    <TableRow 
                      key={m.id}
                      className={`cursor-pointer group hover:bg-[color:var(--paper)] transition-colors ${m.status === 'passive' ? 'opacity-70' : ''}`}
                      onClick={() => setSelectedMember(m)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3.5 py-1">
                          <div className="relative shrink-0">
                            {(m.avatar || m.photo_url || m.photoUrl) ? (
                              <img
                                src={m.avatar || m.photo_url || m.photoUrl}
                                alt={m.name}
                                loading="lazy"
                                className="w-10 h-10 rounded-[4px] object-cover border border-[color:var(--line)] shadow-xs"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] flex items-center justify-center font-bold text-sm shadow-xs">
                                {m.name.split(' ').map((n: string) => n[0]).join('')}
                              </div>
                            )}
                            {isClear && (
                              <div className="absolute -bottom-1 -right-1 bg-[color:var(--paper-card)] rounded-[4px] shadow-xs p-0.5" title="La zi cu cotizațiile">
                                <Star className="fill-[color:var(--ok)] text-[color:var(--ok)]" size={11} />
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-[color:var(--ink)] flex items-center gap-1.5 text-sm sm:text-base font-[family-name:var(--font-ui)]">
                              <span>{m.name}</span>
                            </div>
                            {m.nickname && (
                              <div className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                                @{m.nickname}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const presences = m.presences || 0;
                          const excused = m.excusedAbsences || 0;
                          const unexcused = m.unexcusedAbsences || 0;
                          const { rate, qualification, percentage } = calculateQualification(presences, excused, unexcused, m.status, m.role);
                          const tone = qualTone(qualification);
                          return (
                            <div className="flex items-center gap-2">
                              <div className={`font-bold text-sm font-[family-name:var(--font-ui)] tabular-nums ${tone.text}`}>{rate}</div>
                              {m.status !== 'passive' && (
                                <div className="w-16 h-2 bg-[color:var(--line)] rounded-[4px] overflow-hidden hidden md:block">
                                  <div className={`h-full rounded-[2px] ${tone.bar}`} style={{ width: `${percentage}%` }} />
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                          {m.role === 'admin' ? (m.boardPosition ? m.boardPosition : 'Board') : 'Voluntar'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                          <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${m.status === 'passive' ? 'bg-[color:var(--warn)]' : 'bg-[color:var(--ok)]'}`} />
                          {m.status === 'passive' ? 'Pasiv' : 'Activ'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className={`font-bold text-sm font-[family-name:var(--font-ui)] tabular-nums flex items-center gap-2 ${isClear ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`}>
                          <span>{isClear ? '0 RON' : `${debt} RON`}</span>
                          <span className="text-xs font-semibold font-[family-name:var(--font-ui)]">{isClear ? 'La zi' : 'Restanță'}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {/* Always visible on mobile/tablet, hover on desktop */}
                        {isAdmin && (
                          <div className="flex items-center justify-end gap-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-200 font-[family-name:var(--font-ui)]">
                            <button 
                              className="p-1.5 text-[color:var(--ink-soft)] hover:text-[color:var(--rotary-blue)] hover:bg-[color:var(--paper)] rounded-[4px] transition-colors cursor-pointer"
                              onClick={(e) => { e.stopPropagation(); setSelectedMember(m); }}
                              title="Editează profilul"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button 
                              className="p-1.5 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] rounded-[4px] transition-colors cursor-pointer"
                              onClick={(e) => { e.stopPropagation(); setMemberToDelete(m); }}
                              title="Șterge membrul"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {processedMembers.length === 0 && (
              <div className="p-8 text-center text-[color:var(--ink-soft)] font-semibold text-sm font-[family-name:var(--font-ui)]">
                Nu a fost găsit niciun membru conform filtrelor selectate.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Slide-Over Profile Drawer */}
      <AnimatePresence>
        {selectedMember && (
          <MemberDrawer 
            member={selectedMember} 
            onClose={() => setSelectedMember(null)}
            onUpdateMember={handleUpdateMember}
            onMemberDeleted={(deletedId) => {
              onMemberDeleted?.(deletedId);
              setSelectedMember(null);
            }}
            isAdmin={isAdmin}
            currentUserObj={currentUserObj}
          />
        )}
      </AnimatePresence>

      {/* 5. Confirmation Modal for Member Deletion */}
      <AnimatePresence>
        {memberToDelete && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#101D34]/60 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="relative w-full max-w-sm bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-5 z-[201] text-[color:var(--ink)] space-y-3.5 font-[family-name:var(--font-ui)]"
            >
              <div className="flex items-center gap-2 text-[color:var(--bad)]">
                <AlertCircle size={20} />
                <h3 className="font-semibold text-sm text-[color:var(--ink)] font-[family-name:var(--font-display)]">Ștergi membrul?</h3>
              </div>

              <p className="text-xs text-[color:var(--ink-soft)] leading-relaxed font-[family-name:var(--font-ui)]">
                Vrei să ștergi definitiv membrul <strong className="text-[color:var(--ink)] font-bold">{memberToDelete.name}</strong>
                {memberToDelete.email && <> (<span className="text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">{memberToDelete.email}</span>)</>}
                {memberToDelete.role === 'admin' && <span className="ml-1 text-[color:var(--rotary-blue)] font-bold font-[family-name:var(--font-ui)]">[BOARD]</span>}
                ? Contul dispare din sistem și nu se mai poate recupera.
              </p>

              <div className="flex gap-2.5 pt-1.5 font-[family-name:var(--font-ui)]">
                <button
                  onClick={() => setMemberToDelete(null)}
                  className="flex-1 py-2 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] text-xs font-semibold text-[color:var(--ink)] cursor-pointer"
                >
                  Anulează
                </button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={isDeletingMember}
                  className="flex-1 py-2 rounded-[4px] bg-[color:var(--bad)] hover:opacity-90 text-xs font-bold text-[color:var(--paper-card)] shadow-xs cursor-pointer"
                >
                  {isDeletingMember ? 'Se șterge...' : 'Șterge definitiv'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
