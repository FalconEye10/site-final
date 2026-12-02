import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldAlert, Search, RefreshCw, UserX, UserPlus, Key, 
  RotateCcw, Lock, Eye, FileSpreadsheet, Activity, X,
  ShieldCheck, Lightbulb, MessageSquare, Heart, Calendar, UserCheck
} from 'lucide-react';
import { fetchScoreAuditLogs, ScoreAuditLog } from '../../../utils/supabaseService';
import { downloadXlsx } from '../../../utils/xlsx';
import { toast } from '../../ui/Toast';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import { normalizeDiacritics } from '../../../utils/text';

interface MasterAuditViewProps {
  currentUserObj?: any;
  isAdmin?: boolean;
  members?: any[];
}

export function MasterAuditView({ currentUserObj }: MasterAuditViewProps) {
  const [logs, setLogs] = useState<ScoreAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'PAYMENT' | 'MEMBER' | 'ABSENCE' | 'PROJECT' | 'SUGGESTION' | 'KUDOS'>('ALL');
  const [selectedAdmin, setSelectedAdmin] = useState<string>('ALL');
  const [selectedTimeRange, setSelectedTimeRange] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');
  const [inspectedLog, setInspectedLog] = useState<ScoreAuditLog | null>(null);

  useBodyScrollLock(!!inspectedLog);

  // Check Master Authorization: Role Admin / Presedinte / Board
  const isMasterAuthorized = useMemo(() => {
    if (!currentUserObj) return false;
    const role = (currentUserObj.role || '').toLowerCase().trim();
    const boardPos = (currentUserObj.boardPosition || '').toLowerCase().trim();
    const username = (currentUserObj.username || '').toLowerCase().trim();
    const name = (currentUserObj.name || '').toLowerCase().trim();
    return (
      role === 'admin' ||
      boardPos.includes('presedinte') ||
      boardPos.includes('președinte') ||
      username === 'stan.stefan' ||
      name.includes('stefan stan') ||
      name.includes('stan stefan') ||
      username === 'admin'
    );
  }, [currentUserObj]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await fetchScoreAuditLogs();
      setLogs(data);
    } catch (err) {
      console.error("Failed to load audit logs:", err);
      toast.error("Eroare la încărcarea jurnalului de audit.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  // Distinct Admins for filter dropdown
  const uniqueAdmins = useMemo(() => {
    const adminSet = new Set<string>();
    logs.forEach(l => {
      if (l.adminName) adminSet.add(l.adminName);
    });
    return Array.from(adminSet);
  }, [logs]);

  // Filtered Logs
  const filteredLogs = useMemo(() => {
    const now = new Date().getTime();
    const oneDay = 24 * 60 * 60 * 1000;

    return logs.filter(log => {
      const q = normalizeDiacritics(search);
      const act = (log.action || '').toUpperCase();

      // Category filter
      if (selectedCategory === 'PAYMENT' && !act.includes('PAYMENT')) return false;
      if (selectedCategory === 'MEMBER' && !(act.startsWith('MEMBER_') || act === 'PASSWORD_CHANGE' || act.includes('ROLE') || act.includes('PROFILE'))) return false;
      if (selectedCategory === 'ABSENCE' && !(act.startsWith('ABSENCE') || act.includes('ATTENDANCE') || act.includes('MOTIV'))) return false;
      if (selectedCategory === 'PROJECT' && !(act.startsWith('PROJECT') || act.includes('PROPOSAL'))) return false;
      if (selectedCategory === 'SUGGESTION' && !act.startsWith('SUGGESTION')) return false;
      if (selectedCategory === 'KUDOS' && !act.startsWith('KUDOS')) return false;

      // Admin filter
      if (selectedAdmin !== 'ALL' && log.adminName !== selectedAdmin) return false;

      // Time Range filter
      if (selectedTimeRange !== 'ALL') {
        const logTime = log.createdAt ? new Date(log.createdAt).getTime() : 0;
        if (!logTime || isNaN(logTime)) return false;
        if (selectedTimeRange === 'TODAY' && now - logTime > oneDay) return false;
        if (selectedTimeRange === 'WEEK' && now - logTime > oneDay * 7) return false;
        if (selectedTimeRange === 'MONTH' && now - logTime > oneDay * 30) return false;
      }

      // Search Query
      if (!q) return true;
      return (
        (log.adminName && normalizeDiacritics(log.adminName).includes(q)) ||
        (log.adminUsername && normalizeDiacritics(log.adminUsername).includes(q)) ||
        (log.targetMemberName && normalizeDiacritics(log.targetMemberName).includes(q)) ||
        (log.reason && normalizeDiacritics(log.reason).includes(q)) ||
        (log.action && normalizeDiacritics(log.action).includes(q)) ||
        (log.id && normalizeDiacritics(log.id).includes(q))
      );
    });
  }, [logs, search, selectedCategory, selectedAdmin, selectedTimeRange]);

  // Statistics calculation
  const stats = useMemo(() => {
    let paymentCount = 0;
    let memberCount = 0;
    let absenceCount = 0;
    let projectCount = 0;
    let suggestionCount = 0;
    let kudosCount = 0;

    logs.forEach(l => {
      const act = (l.action || '').toUpperCase();
      if (act.includes('PAYMENT')) paymentCount++;
      else if (act.startsWith('MEMBER_') || act === 'PASSWORD_CHANGE' || act.includes('ROLE') || act.includes('PROFILE')) memberCount++;
      else if (act.startsWith('ABSENCE') || act.includes('ATTENDANCE') || act.includes('MOTIV')) absenceCount++;
      else if (act.startsWith('PROJECT') || act.includes('PROPOSAL')) projectCount++;
      else if (act.startsWith('SUGGESTION')) suggestionCount++;
      else if (act.startsWith('KUDOS')) kudosCount++;
    });

    return {
      total: logs.length,
      paymentCount,
      memberCount,
      absenceCount,
      projectCount,
      suggestionCount,
      kudosCount
    };
  }, [logs]);

  // Export Audit Logs to XLSX
  const handleExportXLSX = () => {
    if (filteredLogs.length === 0) {
      toast.error("Nu există înregistrări de exportat.");
      return;
    }

    const rows = filteredLogs.map((l, index) => [
      index + 1,
      l.id,
      new Date(l.createdAt).toLocaleString('ro-RO'),
      l.adminName || 'Admin',
      l.adminUsername ? `@${l.adminUsername}` : '—',
      l.targetMemberName || '—',
      l.targetMemberId || '—',
      l.action,
      l.points || 0,
      l.reason || '—'
    ]);

    downloadXlsx(`Registru_Audit_Master_${new Date().toISOString().split('T')[0]}`, [
      {
        name: 'Registru Audit Master',
        header: [
          'Nr. Crt',
          'ID Înregistrare',
          'Dată & Oră',
          'Admin / Autor',
          'Username Admin',
          'Membru Vizat',
          'ID Membru',
          'Tip Acțiune',
          'Detalii / Valoare',
          'Motiv / Justificare'
        ],
        rows,
        widths: [8, 25, 20, 22, 18, 22, 12, 18, 12, 40]
      }
    ]);

    toast.success("Registrul de audit master a fost exportat cu succes în format Excel!");
  };

  // If not authorized as Trezorier / Stefan Stan
  if (!isMasterAuthorized) {
    return (
      <div className="p-8 text-center bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] shadow-xs space-y-3 font-[family-name:var(--font-ui)]">
        <Lock size={24} className="text-[color:var(--bad)] mx-auto" />
        <h2 className="text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Acces restricționat</h2>
        <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] max-w-md mx-auto">
          Jurnalul de audit este vizibil doar membrilor autorizați din conducerea clubului.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-[family-name:var(--font-ui)]">
      {/* 1. Header Banner */}
      <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <ShieldAlert size={26} className="text-[color:var(--warn)] shrink-0" />
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
                Jurnal de audit
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)] text-xs font-bold font-[family-name:var(--font-ui)] tabular-nums">
                <ShieldCheck size={12} /> Criptat & Ne-ștergibil
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1">
              Registru de audit append-only pentru toate evenimentele administrative (cotizații, membri, învoiri, proiecte).
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 self-start md:self-center shrink-0 font-[family-name:var(--font-ui)]">
          <button
            onClick={loadLogs}
            disabled={loading}
            className="px-3.5 py-2 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--ink)] text-xs font-bold flex items-center gap-1.5 transition-colors border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] disabled:opacity-50 cursor-pointer"
            title="Reîmprospătează datele de audit"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Sincronizează</span>
          </button>
          <button
            onClick={handleExportXLSX}
            disabled={filteredLogs.length === 0}
            className="px-3.5 py-2 rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet size={14} />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* 2. Top Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 font-[family-name:var(--font-ui)]">
        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 shadow-xs">
          <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Total Evenimente</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--ink)] mt-1">{stats.total}</div>
          <div className="text-xs text-[color:var(--ink-soft)] mt-0.5">Înregistrate în sistem</div>
        </div>

        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 shadow-xs">
          <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Cotizații Încasate</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--ok)] mt-1">{stats.paymentCount}</div>
          <div className="text-xs text-[color:var(--ink-soft)] mt-0.5">Chitanțe electronice</div>
        </div>

        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 shadow-xs">
          <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Gestiune Membri</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--rotary-blue)] mt-1">{stats.memberCount}</div>
          <div className="text-xs text-[color:var(--ink-soft)] mt-0.5">Adăugări / Ștergeri / Parole</div>
        </div>

        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 shadow-xs">
          <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Învoiri & Prezențe</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--rotary-blue)] mt-1">{stats.absenceCount}</div>
          <div className="text-xs text-[color:var(--ink-soft)] mt-0.5">Cereri procesate</div>
        </div>
      </div>

      {/* 3. Filters & Search Bar */}
      <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 sm:p-5 shadow-xs space-y-3.5 font-[family-name:var(--font-ui)]">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3.5 font-[family-name:var(--font-ui)]">
          <div className="relative w-full md:w-96">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)]" />
            <input
              type="text"
              placeholder="Caută după admin, membru, motiv sau ID..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-medium text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] focus:bg-[color:var(--paper-card)] transition-colors"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)] hover:text-[color:var(--ink-soft)] cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap font-[family-name:var(--font-ui)]">
            <select
              value={selectedAdmin}
              onChange={e => setSelectedAdmin(e.target.value)}
              className="px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
            >
              <option value="ALL">Toți administratorii ({uniqueAdmins.length})</option>
              {uniqueAdmins.map(admin => (
                <option key={admin} value={admin}>
                  {admin}
                </option>
              ))}
            </select>

            <select
              value={selectedTimeRange}
              onChange={e => setSelectedTimeRange(e.target.value as any)}
              className="px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
            >
              <option value="ALL">Toate perioadele</option>
              <option value="TODAY">Astăzi (ultimele 24h)</option>
              <option value="WEEK">Ultimele 7 zile</option>
              <option value="MONTH">Ultima lună</option>
            </select>

            <div className="flex items-center bg-[color:var(--paper)] p-0.5 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
              <button
                onClick={() => setViewMode('table')}
                className={`px-3.5 py-1.5 rounded-[4px] text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  viewMode === 'table' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                Tabel
              </button>
              <button
                onClick={() => setViewMode('timeline')}
                className={`px-3.5 py-1.5 rounded-[4px] text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  viewMode === 'timeline' ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs' : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
              >
                Cronologie
              </button>
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1.5 border-t border-[color:var(--line)] font-[family-name:var(--font-ui)]">
          {[
            { id: 'ALL', label: 'Toate Acțiunile', count: stats.total },
            { id: 'PAYMENT', label: 'Cotizații & Plăți', count: stats.paymentCount },
            { id: 'MEMBER', label: 'Gestiune Membri', count: stats.memberCount },
            { id: 'ABSENCE', label: 'Învoiri & Prezențe', count: stats.absenceCount },
            { id: 'PROJECT', label: 'Proiecte & Bugete', count: stats.projectCount },
            { id: 'SUGGESTION', label: 'Casetă Sugestii', count: stats.suggestionCount },
            { id: 'KUDOS', label: 'Kudos & Aprecieri', count: stats.kudosCount },
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id as any)}
              className={`px-3 py-1.5 rounded-[4px] text-xs sm:text-sm font-bold whitespace-nowrap transition-colors border flex items-center gap-2 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] border-[color:var(--ink)] shadow-xs'
                  : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] hover:bg-[color:var(--paper)]'
              }`}
            >
              <span>{cat.label}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded-[4px] font-[family-name:var(--font-ui)] tabular-nums ${
                selectedCategory === cat.id ? 'bg-[color:var(--ink-soft)] text-[color:var(--paper-card)]' : 'bg-[color:var(--line)] text-[color:var(--ink)]'
              }`}>
                {cat.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Table or Timeline Display */}
      {loading ? (
        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] p-12 text-center text-[color:var(--ink)] font-medium flex flex-col items-center gap-2 shadow-xs text-xs sm:text-sm font-[family-name:var(--font-ui)]">
          <RefreshCw size={24} className="animate-spin text-[color:var(--warn)]" />
          <span>Se sincronizează datele de audit master...</span>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] p-12 text-center text-[color:var(--ink-soft)] font-medium shadow-xs text-xs sm:text-sm font-[family-name:var(--font-ui)]">
          Nicio înregistrare găsită.
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] shadow-xs overflow-hidden font-[family-name:var(--font-ui)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
              <thead className="bg-[color:var(--paper)] text-[color:var(--ink)] font-bold border-b border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] font-[family-name:var(--font-ui)] text-xs">
                <tr>
                  <th className="py-3 px-3.5">Dată & Oră</th>
                  <th className="py-3 px-3.5">Admin / Autor</th>
                  <th className="py-3 px-3.5">Membru Vizat</th>
                  <th className="py-3 px-3.5">Tip Acțiune</th>
                  <th className="py-3 px-3.5">Motiv / Justificare</th>
                  <th className="py-3 px-3.5 text-right">Detalii</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--line)] bg-[color:var(--paper-card)] font-[family-name:var(--font-ui)]">
                {filteredLogs.map(log => {
                  const act = (log.action || '').toUpperCase();
                  return (
                    <tr key={log.id} className="hover:bg-[color:var(--paper)] transition-colors">
                      <td className="py-3 px-3.5 font-[family-name:var(--font-ui)] tabular-nums text-xs text-[color:var(--ink-soft)]">{new Date(log.createdAt).toLocaleString('ro-RO')}</td>
                      <td className="py-3 px-3.5 font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-[4px] bg-[color:var(--warn)] shrink-0" />
                          <span className="text-[color:var(--ink)] font-bold">{log.adminName || 'Admin'}</span>
                          {log.adminUsername && (
                            <span className="text-xs font-normal text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">(@{log.adminUsername})</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 font-bold text-[color:var(--ink)]">{log.targetMemberName || '—'}</td>
                      <td className="py-3 px-3.5 whitespace-nowrap font-[family-name:var(--font-ui)]">
                        {act === 'MEMBER_DELETE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--bad)] border border-[color:var(--line)] shadow-xs">
                            <UserX size={13} /> ȘTERGERE MEMBRU
                          </span>
                        ) : act === 'MEMBER_CREATE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] shadow-xs">
                            <UserPlus size={13} /> MEMBRU NOU
                          </span>
                        ) : act === 'PASSWORD_CHANGE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] shadow-xs">
                            <Key size={13} /> PAROLĂ SCHIMBATĂ
                          </span>
                        ) : act.includes('PROFILE') || act.includes('ROLE') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] shadow-xs">
                            <UserCheck size={13} /> EDITARE PROFIL
                          </span>
                        ) : act === 'REVERTED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)] shadow-xs font-[family-name:var(--font-ui)] tabular-nums">
                            <RotateCcw size={13} /> REVERT
                          </span>
                        ) : act.includes('PAYMENT') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)] shadow-xs font-[family-name:var(--font-ui)] tabular-nums">
                            <Activity size={13} /> COTIZAȚIE ({log.points} RON)
                          </span>
                        ) : act.startsWith('ABSENCE') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] shadow-xs">
                            <Calendar size={13} /> ÎNVOIRE
                          </span>
                        ) : act.startsWith('PROJECT') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)] shadow-xs">
                            <Lightbulb size={13} /> PROIECT NOU
                          </span>
                        ) : act.startsWith('SUGGESTION') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] shadow-xs">
                            <MessageSquare size={13} /> SUGESTIE
                          </span>
                        ) : act.startsWith('KUDOS') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] shadow-xs">
                            <Heart size={13} /> KUDOS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold text-xs bg-[color:var(--paper)] text-[color:var(--ink)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] shadow-xs font-[family-name:var(--font-ui)] tabular-nums">
                            <Activity size={13} /> {act}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[color:var(--ink)]">{log.reason || '—'}</td>
                      <td className="py-3 px-3.5 text-right">
                        <button onClick={() => setInspectedLog(log)} className="p-2 bg-[color:var(--paper)] rounded-[4px] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] cursor-pointer"><Eye size={15} /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3 font-[family-name:var(--font-ui)]">
          {filteredLogs.map(log => {
            const act = (log.action || '').toUpperCase();
            return (
              <div key={log.id} className="bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] p-4 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <div className={`p-2.5 rounded-[4px] ${
                    act === 'MEMBER_DELETE' ? 'bg-[color:var(--paper)] text-[color:var(--bad)] border border-[color:var(--line)]' :
                    act === 'MEMBER_CREATE' ? 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)]' :
                    act === 'PASSWORD_CHANGE' ? 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)]' :
                    act === 'REVERTED' ? 'bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)]' :
                    act.startsWith('PROJECT') ? 'bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)]' :
                    act.startsWith('SUGGESTION') ? 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)]' :
                    act.startsWith('KUDOS') ? 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)]' :
                    'bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)]'
                  }`}>
                    {act === 'MEMBER_DELETE' && <UserX size={18} />}
                    {act === 'MEMBER_CREATE' && <UserPlus size={18} />}
                    {act === 'PASSWORD_CHANGE' && <Key size={18} />}
                    {act === 'REVERTED' && <RotateCcw size={18} />}
                    {act.startsWith('PROJECT') && <Lightbulb size={18} />}
                    {act.startsWith('SUGGESTION') && <MessageSquare size={18} />}
                    {act.startsWith('KUDOS') && <Heart size={18} />}
                    {!['MEMBER_DELETE', 'MEMBER_CREATE', 'PASSWORD_CHANGE', 'REVERTED'].includes(act) && !act.startsWith('PROJECT') && !act.startsWith('SUGGESTION') && !act.startsWith('KUDOS') && <Activity size={18} />}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] flex items-center gap-1.5 flex-wrap">
                      <span>{log.adminName || 'Admin'}</span>
                      {log.adminUsername && (
                        <span className="text-xs font-normal text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">(@{log.adminUsername})</span>
                      )}
                      <span className="text-[color:var(--ink-soft)] font-normal">•</span> 
                      <span className="text-xs font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)]">{new Date(log.createdAt).toLocaleString('ro-RO')}</span>
                    </div>
                    <div className="text-xs sm:text-sm text-[color:var(--ink)] mt-0.5">{log.reason}</div>
                  </div>
                </div>
                <button onClick={() => setInspectedLog(log)} className="px-3 py-1 bg-[color:var(--paper)] rounded-[4px] text-xs font-bold hover:bg-[color:var(--line)] cursor-pointer">Inspectează</button>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Inspection Modal */}
      <AnimatePresence>
        {inspectedLog && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-[#101D34]/70 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0"
              onClick={() => setInspectedLog(null)}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              className="relative w-full max-w-lg h-[88vh] max-h-[640px] flex flex-col bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] overflow-hidden z-[201] text-[color:var(--ink)] font-[family-name:var(--font-ui)]"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-[color:var(--paper)] text-[color:var(--ink)] flex items-center justify-between border-b border-[color:var(--line)] font-[family-name:var(--font-ui)] shrink-0">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert size={20} className="text-[color:var(--warn)]" />
                  <h3 className="font-semibold text-base text-[color:var(--ink)] font-[family-name:var(--font-display)]">
                    Detalii înregistrare audit
                  </h3>
                </div>
                <button
                  onClick={() => setInspectedLog(null)}
                  className="p-2.5 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper-card)] hover:bg-[color:var(--line)] text-[color:var(--ink)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div 
                className="p-5 sm:p-6 space-y-4 text-xs sm:text-sm font-[family-name:var(--font-ui)] flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div className="grid grid-cols-2 gap-3 bg-[color:var(--paper)] p-3.5 rounded-[4px] border border-[color:var(--line)]">
                  <div>
                    <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">ID Înregistrare</div>
                    <div className="font-[family-name:var(--font-ui)] tabular-nums font-bold text-[color:var(--ink)] break-all text-xs sm:text-sm mt-0.5">{inspectedLog.id}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Dată & Oră Exactă</div>
                    <div className="font-[family-name:var(--font-ui)] tabular-nums font-bold text-[color:var(--ink)] text-xs sm:text-sm mt-0.5">
                      {new Date(inspectedLog.createdAt).toLocaleString('ro-RO')}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Administrator Responsabil</div>
                  <div className="p-3 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] flex items-center justify-between font-[family-name:var(--font-ui)]">
                    <span className="font-bold text-[color:var(--ink)] text-xs sm:text-sm">{inspectedLog.adminName || 'Admin'}</span>
                    {inspectedLog.adminUsername && (
                      <span className="font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)] text-xs">@{inspectedLog.adminUsername}</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Membru Vizat</div>
                  <div className="p-3 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] flex items-center justify-between font-[family-name:var(--font-ui)]">
                    <span className="font-bold text-[color:var(--ink)] text-xs sm:text-sm">{inspectedLog.targetMemberName || '—'}</span>
                    {inspectedLog.targetMemberId && (
                      <span className="font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)] text-xs">ID: {inspectedLog.targetMemberId}</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Motiv & Justificare Completă</div>
                  <div className="p-3.5 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] text-[color:var(--ink)] font-medium leading-relaxed font-[family-name:var(--font-ui)] text-xs sm:text-sm">
                    {inspectedLog.reason}
                  </div>
                </div>

                <div className="pt-2 font-[family-name:var(--font-ui)]">
                  <button
                    onClick={() => setInspectedLog(null)}
                    className="w-full py-3 rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Închide Fereastra
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
