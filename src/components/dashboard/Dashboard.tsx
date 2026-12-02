import { useState, useEffect, useMemo, useId, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Users, Users2, CheckCircle, Calendar as CalendarIcon,
  Lightbulb, Globe, CreditCard, PieChart, FileText,
  User, LogOut, Search,
  AlertCircle, Download,
  Wallet, RotateCcw, MessageSquare, Megaphone,
  Upload, Eye, EyeOff, Clock, MapPin, Send,
  Menu, X, ChevronsLeft, ChevronsRight, ChevronDown, Settings, Sun, Moon,
  Heart, MessageSquarePlus, Compass
} from 'lucide-react';

import { CommandPalette, type CommandNavItem } from './CommandPalette';
import { calculateDebt, calculateQualification, generateMemberLedger } from '../../utils/finance';
import { fetchMembers, updateMemberFields, revertLatestTreasuryPayment, fetchAllTreasuryPayments, isSystemAccount, subscribeToTable } from '../../utils/supabaseService';
import { formatRomaniaDate, formatRomaniaDateTime, getRomaniaDateTimeMs, getRomaniaTodayString, ROMANIA_TIMEZONE } from '../../utils/romaniaTime';
import { isBoardMember } from '../../utils/permissions';
import { supabase } from '../../supabase';
import { toast } from '../ui/Toast';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { APP_VERSION } from '../../version';
import { normalizeDiacritics } from '../../utils/text';
import { NotificationsDropdown } from './NotificationsDropdown';
import { MemberActivityHub } from './hubs/MemberActivityHub';
import { MemberCommunityHub } from './hubs/MemberCommunityHub';
import { AdminTeamHub } from './hubs/AdminTeamHub';
import { AdminFinanceHub } from './hubs/AdminFinanceHub';
import { AdminCommunityHub } from './hubs/AdminCommunityHub';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { ShieldAlert, Zap, Sparkles } from 'lucide-react';
import { LazySignature } from '../ui/LazySignature';
import { fallbackAvatar } from '../../utils/avatar';

// Lazy-loaded Views & Modals for optimum performance and minimal bundle footprint
const MembersView = lazy(() => import('./views/MembersView').then(m => ({ default: m.MembersView })));
const AttendanceView = lazy(() => import('./views/AttendanceView').then(m => ({ default: m.AttendanceView })));
const EventsView = lazy(() => import('./views/EventsView').then(m => ({ default: m.EventsView })));
const IdeasView = lazy(() => import('./views/IdeasView').then(m => ({ default: m.IdeasView })));
const CommunityIdeasView = lazy(() => import('./views/CommunityIdeasView').then(m => ({ default: m.CommunityIdeasView })));
const RepartizareView = lazy(() => import('./views/RepartizareView').then(m => ({ default: m.RepartizareView })));
const ProjectProposalsView = lazy(() => import('./views/ProjectProposalsView').then(m => ({ default: m.ProjectProposalsView })));
const NewsView = lazy(() => import('./views/NewsView').then(m => ({ default: m.NewsView })));
const BudgetView = lazy(() => import('./views/BudgetView').then(m => ({ default: m.BudgetView })));
const KudosView = lazy(() => import('./views/KudosView').then(m => ({ default: m.KudosView })));
const SuggestionsView = lazy(() => import('./views/SuggestionsView').then(m => ({ default: m.SuggestionsView })));
const MasterAuditView = lazy(() => import('./views/MasterAuditView').then(m => ({ default: m.MasterAuditView })));
const AddMemberModal = lazy(() => import('../members/AddMemberModal').then(m => ({ default: m.AddMemberModal })));
const PlatformTutorialModal = lazy(() => import('./PlatformTutorialModal').then(m => ({ default: m.PlatformTutorialModal })));
const UpdateLogModal = lazy(() => import('./UpdateLogModal').then(m => ({ default: m.UpdateLogModal })));

function ViewLoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse p-2 sm:p-4">
      <div className="h-9 bg-[var(--line)] rounded-[4px] w-48 mb-6" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="h-24 bg-[var(--line)] rounded-[6px]" />
        <div className="h-24 bg-[var(--line)] rounded-[6px]" />
        <div className="h-24 bg-[var(--line)] rounded-[6px]" />
        <div className="h-24 bg-[var(--line)] rounded-[6px]" />
      </div>
      <div className="h-64 bg-[var(--line)] rounded-[6px]" />
    </div>
  );
}

interface DashboardProps {
  username: string;
  currentMember?: any;
  currentMemberId?: string;
  onLogout: () => void;
}

const easeOut: [number, number, number, number] = [0.23, 1, 0.32, 1];

const Card = ({ children, className = '', onClick }: { children: React.ReactNode, className?: string, onClick?: () => void }) => (
  <div
    onClick={onClick}
    className={`civic-card bg-[var(--paper-card)] text-[color:var(--ink)] border border-[var(--line)] p-5 rounded-[6px] transition-colors duration-150 ${
      onClick ? 'cursor-pointer hover:border-[color:var(--rotary-blue)] focus-ring' : ''
    } ${className}`}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
    role={onClick ? 'button' : undefined}
  >
    {children}
  </div>
);

// Date, Time & Day Widget (flashes red when an event is ongoing)
function ClockWidget({ events }: { events: any[] }) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Check if any event is ongoing (active)
  const ongoingEvent = events.find(event => {
    if (event.attendanceClosed) return false;
    if (!event.date || !event.time) return false;
    const eventStart = getRomaniaDateTimeMs(event.date, event.time);
    const eventEnd = eventStart + 2 * 60 * 60 * 1000; // default 2 hours duration
    const now = time.getTime();
    return now >= eventStart && now <= eventEnd;
  });

  const formatTime = (date: Date) => {
    return new Intl.DateTimeFormat('ro-RO', { timeZone: ROMANIA_TIMEZONE, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date);
  };

  const formatDate = (date: Date) => {
    return formatRomaniaDate(date, { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const formatDay = (date: Date) => {
    const day = formatRomaniaDate(date, { weekday: 'long' });
    return day.charAt(0).toUpperCase() + day.slice(1);
  };

  if (ongoingEvent) {
    return (
      <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 bg-[var(--paper-card)] text-[color:var(--ink)] border border-[var(--line)] rounded-[4px] transition-colors shrink-0">
        <div className="flex flex-col text-left">
          <span className="text-xs font-semibold text-[color:var(--bad)] flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--bad)]" aria-hidden="true" />
            În desfășurare
          </span>
          <span className="text-xs font-semibold truncate max-w-[120px] md:max-w-[160px] font-[family-name:var(--font-ui)]" title={ongoingEvent.title}>
            {ongoingEvent.title}
          </span>
        </div>
        <div className="w-px h-6 bg-[var(--line)]" />
        <div className="flex flex-col text-right shrink-0 tabular-nums">
          <span className="text-xs md:text-sm font-bold tracking-tight">{formatTime(time)}</span>
          <span className="text-xs text-[color:var(--ink-soft)]">{formatDay(time)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="hidden 2xl:flex items-center gap-3 px-3 py-1.5 bg-[var(--paper-card)] border border-[var(--line)] rounded-[4px] transition-colors shrink-0">
      <div className="flex flex-col text-left">
        <span className="text-xs text-[color:var(--ink-soft)]">{formatDay(time)}</span>
        <span className="text-xs font-semibold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{formatDate(time)}</span>
      </div>
      <div className="w-px h-6 bg-[var(--line)]" />
      <div className="text-xs md:text-sm font-bold tabular-nums text-[color:var(--ink)] shrink-0">
        {formatTime(time)}
      </div>
    </div>
  );
}

// ==========================================
// VIEWS
// ==========================================

// 1. Dashboard View
interface ViewDashboardProps {
  members: any[];
  currentUserObj: any;
  isAdmin: boolean;
  onNavigateToSection: (section: string) => void;
  onRedirectToExcuse: (eventId: string) => void;
  events: any[];
}

interface Poll {
  id?: string;
  question: string;
  options: string[];
  votes: Record<string, number | number[]>;
  isActive?: boolean;
  closed?: boolean;
  isMultipleChoice?: boolean;
  createdAt?: string;
}

const ViewDashboard = ({ members, currentUserObj, isAdmin, onNavigateToSection, onRedirectToExcuse, events }: ViewDashboardProps) => {
  const [activePoll, setActivePoll] = useState<Poll | null>(null);
  const [latestNews, setLatestNews] = useState<any | null>(null);
  const [nextEvent, setNextEvent] = useState<any | null>(null);
  useEffect(() => {
    // 1. Live Poll Subscription
    const fetchLatestPoll = async () => {
      const { data, error } = await supabase
        .from('polls')
        .select('*')
        .order('createdAt', { ascending: false })
        .limit(1);
      if (!error && data && data.length > 0) {
        const poll = data[0];
        setActivePoll({ ...poll, closed: poll.isActive === false });
      } else {
        setActivePoll(null);
      }
    };
    fetchLatestPoll();

    // 2. Latest News Subscription
    const fetchLatestNews = async () => {
      const { data, error } = await supabase
        .from('news')
        .select('*')
        .order('createdAt', { ascending: false })
        .limit(1);
      if (!error && data && data.length > 0) {
        setLatestNews(data[0]);
      } else {
        setLatestNews(null);
      }
    };
    fetchLatestNews();

    // 3. Next Event Live Subscription
    const fetchEvents = async () => {
      const { data, error } = await supabase
        .from('events')
        .select('*');
      if (!error && data) {
        const now = Date.now();
        const futureEvents = data
          .filter((ev: any) => !ev.attendanceClosed)
          .map((ev: any) => ({ ...ev, timeStamp: getRomaniaDateTimeMs(ev.date, ev.time) }))
          .filter((ev: any) => ev.timeStamp >= now)
          .sort((a: any, b: any) => a.timeStamp - b.timeStamp);
        setNextEvent(futureEvents.length > 0 ? futureEvents[0] : null);
      }
    };
    fetchEvents();

    const pollsChannel = supabase.channel('dashboard_polls').on('postgres_changes', { event: '*', schema: 'public', table: 'polls' }, () => { fetchLatestPoll(); }).subscribe();
    const newsChannel = supabase.channel('dashboard_news').on('postgres_changes', { event: '*', schema: 'public', table: 'news' }, () => { fetchLatestNews(); }).subscribe();
    const eventsChannel = supabase.channel('dashboard_events').on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => { fetchEvents(); }).subscribe();

    return () => {
      supabase.removeChannel(pollsChannel);
      supabase.removeChannel(newsChannel);
      supabase.removeChannel(eventsChannel);
    };
  }, []);

  const handleVote = async (optionIndex: number) => {
    if (activePoll?.closed) {
      toast.error("Acest sondaj este închis. Votarea nu mai este posibilă.");
      return;
    }
    if (!currentUserObj) {
      toast.error("Trebuie să fii conectat ca membru pentru a vota.");
      return;
    }
    const userId = currentUserObj.id || currentUserObj.username;
    if (!userId || !activePoll?.id) return;

    try {
      const currentVotes = { ...(activePoll.votes || {}) };
      currentVotes[userId] = optionIndex;

      const { error } = await supabase
        .from('polls')
        .update({ votes: currentVotes })
        .eq('id', activePoll.id);
      if (error) throw error;
      toast.success("Votul tău a fost înregistrat!");
    } catch (err) {
      console.error("Failed to vote", err);
      toast.error("Eroare la înregistrarea votului.");
    }
  };

  const handleClosePoll = async () => {
    if (!activePoll?.id) return;
    try {
      const { error } = await supabase
        .from('polls')
        .update({ isActive: false })
        .eq('id', activePoll.id);
      if (error) throw error;
      toast.success("Sondajul a fost închis! Rezultatele finale sunt acum vizibile.");
    } catch (err) {
      console.error("Failed to close poll", err);
      toast.error("Eroare la închiderea sondajului.");
    }
  };

  const handleArchivePoll = async () => {
    if (!activePoll?.id) return;
    try {
      const archiveId = `archived_${Date.now()}`;
      const { error: insertErr } = await supabase.from('archived_polls').insert({
        id: archiveId,
        question: activePoll.question,
        options: activePoll.options,
        votes: activePoll.votes,
        isActive: activePoll.isActive,
        isMultipleChoice: activePoll.isMultipleChoice,
        createdAt: activePoll.createdAt,
        archivedAt: new Date().toISOString()
      });
      if (insertErr) throw insertErr;

      const { error: deleteErr } = await supabase.from('polls').delete().eq('id', activePoll.id);
      if (deleteErr) throw deleteErr;
      toast.success("Sondajul a fost arhivat cu succes!");
    } catch (err) {
      console.error("Failed to archive poll", err);
      toast.error("Eroare la arhivarea sondajului.");
    }
  };

  const membersCount = members.length;

  const { totalCollected, totalGlobalDebt, complianceRate } = useMemo(() => {
    let collected = 0;
    let debt = 0;
    for (const m of members) {
      if (isSystemAccount(m)) continue;
      collected += (m.totalPaid || 0);
      debt += calculateDebt(m.joinDate, m.totalPaid || 0);
    }
    const rate = (collected + debt > 0) ? Math.round((collected / (collected + debt)) * 100) : 0;
    return { totalCollected: collected, totalGlobalDebt: debt, complianceRate: rate };
  }, [members]);

  const personalDebt = useMemo(() => {
    return currentUserObj ? calculateDebt(currentUserObj.joinDate, currentUserObj.totalPaid || 0) : 0;
  }, [currentUserObj]);

  const personalHours = isBoardMember(currentUserObj)
    ? 0
    : Number(currentUserObj?.hours || currentUserObj?.stats?.hours || 0);
  const personalProjects = Number(currentUserObj?.stats?.projects || 0);

  const topVolunteers = useMemo(() => {
    const getMemberHours = (m: any) => Number(m.hours || m.stats?.hours || 0);
    return members
      .filter(m => !isBoardMember(m) && !isSystemAccount(m))
      .sort((a, b) => {
        const diff = getMemberHours(b) - getMemberHours(a);
        if (diff !== 0) return diff;
        const projDiff = (b.stats?.projects || 0) - (a.stats?.projects || 0);
        if (projDiff !== 0) return projDiff;
        return (a.name || '').localeCompare(b.name || '');
      })
      .slice(0, 3);
  }, [members]);


  const totalVotes = activePoll ? Object.keys(activePoll.votes || {}).length : 0;
  const userVote = currentUserObj && activePoll ? (activePoll.votes || {})[currentUserObj.id || currentUserObj.username] : undefined;

  // combined volunteer stats (excluding Board / Admin members from total volunteer hours)
  const totalCombinedHours = useMemo(() => {
    return members
      .filter(m => !isBoardMember(m) && !isSystemAccount(m))
      .reduce((sum, m) => sum + Number(m.hours || m.stats?.hours || 0), 0);
  }, [members]);

  const totalCombinedProjects = events.filter(e => e.type === 'project').length;
  const targetMonthlyHours = 500;
  const targetPercentage = Math.min(100, Math.round((totalCombinedHours / targetMonthlyHours) * 100));

  // Next Event calculations conform Orei României
  const { countdownDays, enrolledCommittees } = useMemo(() => {
    let days = 0;
    const enrolled: string[] = [];
    if (nextEvent) {
      const eventMidnightMs = getRomaniaDateTimeMs(nextEvent.date, '00:00');
      const todayMidnightMs = getRomaniaDateTimeMs(getRomaniaTodayString(), '00:00');
      days = Math.max(0, Math.round((eventMidnightMs - todayMidnightMs) / 86400000));

      if (nextEvent.type === 'project' && nextEvent.committees && currentUserObj) {
        Object.values(nextEvent.committees).forEach((comm: any) => {
          const isMember = comm.members?.includes(currentUserObj.id);
          const isCoordinator = comm.coordinatorId === currentUserObj.id;
          if (isMember || isCoordinator) {
            enrolled.push(comm.name);
          }
        });
      }
    }
    return { countdownDays: days, enrolledCommittees: enrolled };
  }, [nextEvent, currentUserObj]);

  // Calculate dynamic stats for logged-in member
  const statsObj = currentUserObj?.stats || { presences: 0, excusedAbsences: 0, unexcusedAbsences: 0 };
  const personalQualObj = calculateQualification(
    currentUserObj?.presences ?? statsObj.presences ?? 0,
    currentUserObj?.excusedAbsences ?? statsObj.excusedAbsences ?? 0,
    currentUserObj?.unexcusedAbsences ?? statsObj.unexcusedAbsences ?? 0,
    currentUserObj?.status,
    currentUserObj?.role
  );

  return (
    <div className="space-y-6 animate-fade-in pb-12 font-[family-name:var(--font-ui)] text-[color:var(--ink)]">
      {/* 0. Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-3 border-b border-[var(--line)]">
        <div>
          <p className="text-sm text-[color:var(--ink-soft)] mb-1">
            {(() => { const h = new Date().getHours(); return h < 12 ? 'Bună dimineața' : h < 18 ? 'Bună ziua' : 'Bună seara'; })()}
          </p>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)] leading-tight">
            {isAdmin ? 'Panou administrativ' : (currentUserObj?.name || currentUserObj?.nickname || 'Voluntar')}
            <span className="text-[color:var(--ink-soft)] font-normal mx-2" aria-hidden="true">/</span>
            <span className="text-[color:var(--ink-soft)] font-normal text-xl sm:text-2xl">Interact Camena</span>
          </h1>
        </div>
        <div className="text-sm text-[color:var(--ink-soft)] shrink-0 first-letter:uppercase">
          {formatRomaniaDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
      </div>

      {/* 1. Primary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {isAdmin ? (
          <>
            <Card
              className="group"
              onClick={() => onNavigateToSection('membri')}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-sm font-medium text-[color:var(--ink-soft)] block mb-1.5">
                    Membri
                  </span>
                  <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {membersCount}
                  </div>
                </div>
                <div className="w-10 h-10 flex items-center justify-center shrink-0 text-[color:var(--ink-soft)]" aria-hidden="true">
                  <Users size={20} />
                </div>
              </div>
              <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span>În registrul clubului</span>
                <span className="text-[color:var(--rotary-blue)] font-semibold group-hover:underline">Deschide →</span>
              </div>
            </Card>

            <Card
              className="group"
              onClick={() => onNavigateToSection('istoric')}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-sm font-medium text-[color:var(--ink-soft)] block mb-1.5">
                    Cotizații încasate
                  </span>
                  <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {totalCollected} <span className="text-base font-[family-name:var(--font-ui)] font-medium text-[color:var(--ink-soft)]">lei</span>
                  </div>
                </div>
                <div className="w-10 h-10 flex items-center justify-center shrink-0 text-[color:var(--ink-soft)]" aria-hidden="true">
                  <Wallet size={20} />
                </div>
              </div>
              <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span>Total plătit de membri</span>
                <span className="text-[color:var(--rotary-blue)] font-semibold group-hover:underline">Registru →</span>
              </div>
            </Card>

            <Card
              className="group"
              onClick={() => onNavigateToSection('istoric')}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-sm font-medium text-[color:var(--ink-soft)] block mb-1.5">
                    Restanțe
                  </span>
                  <div className={`text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums ${totalGlobalDebt === 0 ? 'text-[color:var(--ink)]' : 'text-[color:var(--bad)]'}`}>
                    {totalGlobalDebt === 0 ? '0' : totalGlobalDebt} <span className="text-base font-[family-name:var(--font-ui)] font-medium text-[color:var(--ink-soft)]">lei</span>
                  </div>
                </div>
                <div className={`w-10 h-10 flex items-center justify-center shrink-0 ${totalGlobalDebt === 0 ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`} aria-hidden="true">
                  {totalGlobalDebt === 0 ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
                </div>
              </div>
              <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span>{totalGlobalDebt === 0 ? 'Toate cotizațiile sunt la zi' : 'Cotizații neachitate'}</span>
                <span className="text-[color:var(--rotary-blue)] font-semibold group-hover:underline">
                  {totalGlobalDebt === 0 ? 'Verifică →' : 'Detalii →'}
                </span>
              </div>
            </Card>
          </>
        ) : (
          <>
            <Card
              className="group"
              onClick={() => onNavigateToSection('profil')}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-sm font-medium text-[color:var(--ink-soft)] block mb-1.5">
                    Cotizație
                  </span>
                  <div className="text-2xl sm:text-3xl font-[family-name:var(--font-display)] font-semibold tabular-nums">
                    {personalDebt === 0 ? (
                      <span className="text-[color:var(--ink)] flex items-baseline gap-2">
                        0 lei <span className="text-sm font-[family-name:var(--font-ui)] font-semibold text-[color:var(--ok)]">la zi</span>
                      </span>
                    ) : (
                      <span className="text-[color:var(--bad)]">{personalDebt} lei <span className="text-sm font-[family-name:var(--font-ui)] font-normal">restanță</span></span>
                    )}
                  </div>
                </div>
                <div className={`w-10 h-10 flex items-center justify-center shrink-0 ${personalDebt === 0 ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`} aria-hidden="true">
                  {personalDebt === 0 ? <CheckCircle size={20} /> : <CreditCard size={20} />}
                </div>
              </div>
              <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span>{personalDebt === 0 ? 'Fără restanțe' : 'Restanță la cotizație'}</span>
                <span className="text-[color:var(--rotary-blue)] font-semibold group-hover:underline">Fișă →</span>
              </div>
            </Card>

            <Card
              className="group"
              onClick={() => onNavigateToSection('prezenta')}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-sm font-medium text-[color:var(--ink-soft)] block mb-1.5">
                    Ore de voluntariat
                  </span>
                  <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {personalHours} <span className="text-base font-[family-name:var(--font-ui)] font-normal text-[color:var(--ink-soft)]">ore</span>
                  </div>
                </div>
                <div className="w-10 h-10 flex items-center justify-center shrink-0 text-[color:var(--ink-soft)]" aria-hidden="true">
                  <Clock size={20} />
                </div>
              </div>
              <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span>Trecute în fișa ta</span>
                <span className="text-[color:var(--rotary-blue)] font-semibold group-hover:underline">Prezențe →</span>
              </div>
            </Card>

            <Card
              className="group"
              onClick={() => onNavigateToSection('proiecte')}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-sm font-medium text-[color:var(--ink-soft)] block mb-1.5">
                    Proiecte
                  </span>
                  <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {personalProjects}
                  </div>
                </div>
                <div className="w-10 h-10 flex items-center justify-center shrink-0 text-[color:var(--ink-soft)]" aria-hidden="true">
                  <Lightbulb size={20} />
                </div>
              </div>
              <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span>Trecute în fișa ta</span>
                <span className="text-[color:var(--rotary-blue)] font-semibold group-hover:underline">Inițiative →</span>
              </div>
            </Card>
          </>
        )}
      </div>


      {/* 2. Latest news */}
      {latestNews && (
        <div
          onClick={() => onNavigateToSection('stiri')}
          className="bg-[var(--paper-card)] text-[color:var(--ink)] p-5 md:p-6 rounded-[6px] border border-[var(--line)] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 cursor-pointer hover:border-[color:var(--rotary-blue)] transition-colors duration-150 focus-ring"
          tabIndex={0}
          role="button"
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigateToSection('stiri'); } }}
        >
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 flex items-center justify-center shrink-0 text-[color:var(--ink-soft)]" aria-hidden="true">
              <Megaphone size={22} />
            </div>
            <div>
              <div className="text-sm text-[color:var(--ink-soft)] mb-1">
                Ultimul comunicat
              </div>
              <h3 className="text-xl sm:text-2xl font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)] leading-snug">
                {latestNews.title}
              </h3>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] line-clamp-1 mt-1 max-w-3xl">
                {latestNews.content}
              </p>
            </div>
          </div>
          <div className="text-sm font-semibold text-[color:var(--rotary-blue)] shrink-0 self-end md:self-center">
            Citește &rarr;
          </div>
        </div>
      )}

      {/* 3. Main grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        {/* Left column: poll or projects */}
        {activePoll ? (
          <Card className="md:col-span-7 lg:col-span-8 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-baseline gap-3 pb-3 border-b border-[var(--line)] mb-4">
                <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                  {activePoll.closed ? 'Rezultatele sondajului' : 'Sondaj deschis'}
                </h3>
                <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] tabular-nums shrink-0">
                  {activePoll.closed ? 'Încheiat' : 'Activ'} · {totalVotes} {totalVotes === 1 ? 'vot' : 'voturi'}
                </span>
              </div>

              <div className="space-y-4">
                <h4 className="text-base sm:text-lg font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)] leading-snug">
                  {activePoll.question}
                </h4>

                <div className="space-y-2.5">
                  {(activePoll.options || []).map((option, idx) => {
                    const optionVotes = Object.values(activePoll.votes || {}).filter(v => Array.isArray(v) ? v.includes(idx) : v === idx).length;
                    const percentage = totalVotes > 0 ? Math.round((optionVotes / totalVotes) * 100) : 0;
                    const isSelected = Array.isArray(userVote) ? userVote.includes(idx) : userVote === idx;

                    if (activePoll.closed) {
                      return (
                        <div
                          key={idx}
                          className={`w-full p-3.5 sm:p-4 rounded-[4px] border relative overflow-hidden flex items-center justify-between bg-[var(--paper-card)] ${
                            isSelected
                              ? 'border-[color:var(--ink)]'
                              : 'border-[var(--line)]'
                          }`}
                        >
                          <div
                            className="absolute left-0 top-0 bottom-0 bg-[var(--line)] transition-[width] duration-200 ease-out z-0"
                            style={{ width: `${percentage}%` }}
                          />
                          <span className="text-xs sm:text-sm font-semibold z-10 relative flex items-center gap-2 text-[color:var(--ink)]">
                            {isSelected && <span className="font-bold" aria-label="votul tău">✓</span>}
                            {option}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold tabular-nums z-10 relative text-[color:var(--ink-soft)]">
                            {optionVotes} ({percentage}%)
                          </span>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={idx}
                        onClick={() => handleVote(idx)}
                        className={`w-full text-left p-3.5 sm:p-4 rounded-[4px] border transition-colors duration-150 relative overflow-hidden flex items-center justify-between cursor-pointer focus-ring bg-[var(--paper-card)] ${
                          isSelected
                            ? 'border-[color:var(--rotary-blue)]'
                            : 'border-[var(--line)] hover:border-[color:var(--ink-soft)]'
                        }`}
                      >
                        <div
                          className="absolute left-0 top-0 bottom-0 bg-[var(--line)] transition-[width] duration-200 ease-out z-0"
                          style={{ width: `${percentage}%` }}
                        />
                        <span className="text-xs sm:text-sm font-semibold z-10 relative flex items-center gap-2 text-[color:var(--ink)]">
                          {isSelected && <span className="text-[color:var(--rotary-blue)] font-bold" aria-label="votul tău">✓</span>}
                          {option}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold tabular-nums z-10 relative text-[color:var(--ink-soft)]">
                          {percentage}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="mt-5 pt-3 border-t border-[var(--line)] flex gap-3">
                {activePoll.closed ? (
                  <button
                    onClick={handleArchivePoll}
                    className="btn-civic-secondary min-h-10 py-1.5 px-3 text-sm font-semibold cursor-pointer"
                  >
                    Arhivează rezultatele
                  </button>
                ) : (
                  <button
                    onClick={handleClosePoll}
                    className="btn-civic-primary min-h-10 py-1.5 px-3 text-sm font-semibold cursor-pointer"
                  >
                    Închide votarea
                  </button>
                )}
              </div>
            )}
          </Card>
        ) : (
          <Card className="md:col-span-7 lg:col-span-8 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-[var(--line)] mb-2">
                <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                  Proiecte în desfășurare
                </h3>
              </div>

              {events.filter(e => e.type === 'project' && !e.attendanceClosed).length > 0 ? (
                <div className="divide-y divide-[var(--line)]">
                  {events.filter(e => e.type === 'project' && !e.attendanceClosed).slice(0, 3).map((proj) => (
                    <div
                      key={proj.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm sm:text-base text-[color:var(--ink)]">
                          {proj.title}
                        </h4>
                        <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-0.5 flex items-center gap-1">
                          <MapPin size={13} aria-hidden="true" /> {proj.location || 'Locație comunicată intern'}
                        </p>
                      </div>
                      <button
                        onClick={() => onNavigateToSection('proiecte')}
                        className="btn-civic-secondary min-h-10 py-1 px-3 text-sm font-semibold cursor-pointer shrink-0"
                      >
                        Detalii
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-[color:var(--ink-soft)]">
                  Niciun proiect în desfășurare acum.
                </div>
              )}
            </div>

            {!isAdmin && (
              <div className="mt-4 border-t border-[var(--line)] pt-2 flex justify-end items-center text-sm">
                <button
                  onClick={() => onNavigateToSection('proiecte')}
                  className="min-h-10 inline-flex items-center text-[color:var(--rotary-blue)] font-semibold hover:underline focus-ring"
                >
                  Propune un proiect &rarr;
                </button>
              </div>
            )}
          </Card>
        )}

        {/* Right column: next meeting */}
        <Card className="md:col-span-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center pb-3 border-b border-[var(--line)] mb-4">
              <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                Următoarea întâlnire
              </h3>
            </div>

            {nextEvent ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="text-center pr-3.5 border-r border-[var(--line)] min-w-[70px] shrink-0">
                    <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)] leading-none">
                      {countdownDays}
                    </div>
                    <div className="text-xs text-[color:var(--ink-soft)] mt-1">
                      {countdownDays === 1 ? 'zi' : 'zile'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-semibold text-sm sm:text-base text-[color:var(--ink)] truncate" title={nextEvent.title}>
                      {nextEvent.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-0.5 flex items-center gap-1">
                      <MapPin size={13} aria-hidden="true" /> {nextEvent.location || 'Sediu Interact'}
                    </p>
                    <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] tabular-nums mt-0.5">
                      {formatRomaniaDate(nextEvent.date, { weekday: 'short', day: 'numeric', month: 'short' })} la {nextEvent.time}
                    </p>
                  </div>
                </div>

                {nextEvent.type === 'project' ? (
                  <div className="pt-3 border-t border-[var(--line)] space-y-1">
                    <div className="text-xs font-medium text-[color:var(--ink-soft)]">
                      Comitet
                    </div>
                    {enrolledCommittees.length > 0 ? (
                      <p className="text-sm text-[color:var(--ink)] flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)] shrink-0" aria-hidden="true" />
                        <span>Înscris în: <strong className="font-semibold">{enrolledCommittees.join(', ')}</strong></span>
                      </p>
                    ) : (
                      <p className="text-sm text-[color:var(--ink-soft)]">
                        Nu ești înscris într-un comitet pentru această acțiune.
                      </p>
                    )}
                  </div>
                ) : currentUserObj?.role === 'admin' ? (
                  <div className="pt-3 border-t border-[var(--line)] text-sm text-[color:var(--ink-soft)]">
                    Membru în consiliul director
                  </div>
                ) : nextEvent?.id ? (
                  <div className="pt-2 border-t border-[var(--line)] flex justify-end items-center text-sm">
                    <button
                      onClick={() => onRedirectToExcuse(nextEvent.id)}
                      className="min-h-10 inline-flex items-center font-semibold text-[color:var(--rotary-blue)] hover:underline cursor-pointer focus-ring"
                    >
                      Cere învoire &rarr;
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-[color:var(--ink-soft)]">
                Nicio întâlnire programată.
              </div>
            )}
          </div>
        </Card>

        {/* Dues */}
        {isAdmin ? (
          <Card className="md:col-span-5 lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-[var(--line)] mb-4">
                <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                  Cotizațiile clubului
                </h3>
              </div>

              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="text-sm text-[color:var(--ink-soft)]">
                    Achitat din total
                  </div>
                  <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {complianceRate}%
                  </div>
                </div>
                <div className="text-right text-xs sm:text-sm tabular-nums space-y-0.5">
                  <div className="text-[color:var(--ink)]"><span className="font-semibold">{totalCollected} lei</span> încasat</div>
                  <div className={totalGlobalDebt > 0 ? 'text-[color:var(--bad)]' : 'text-[color:var(--ink-soft)]'}><span className="font-semibold">{totalGlobalDebt} lei</span> restant</div>
                </div>
              </div>
            </div>
            <button
              onClick={() => onNavigateToSection('istoric')}
              className="w-full mt-4 min-h-10 py-2.5 btn-civic-secondary text-sm font-semibold"
            >
              Registrul de plăți &rarr;
            </button>
          </Card>
        ) : (
          <Card className="md:col-span-5 lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-[var(--line)] mb-4">
                <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                  Cotizația ta
                </h3>
              </div>

              <div>
                <span className="text-sm text-[color:var(--ink-soft)] block">
                  Total achitat
                </span>
                <span className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)] block mt-1">
                  {currentUserObj?.totalPaid || 0} <span className="text-base font-[family-name:var(--font-ui)] font-normal text-[color:var(--ink-soft)]">lei</span>
                </span>
              </div>
            </div>
            <button
              onClick={() => onNavigateToSection('profil')}
              className="w-full mt-4 min-h-10 py-2.5 btn-civic-secondary text-sm font-semibold"
            >
              Fișa de plată &rarr;
            </button>
          </Card>
        )}

        {/* Project proposals */}
        <Card className="md:col-span-7 lg:col-span-7 flex flex-col justify-between">
          <div className="pb-3 border-b border-[var(--line)]">
            <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
              Propuneri de proiecte
            </h3>
            <p className="text-sm text-[color:var(--ink-soft)] mt-1">
              {isAdmin ? 'Propunerile trimise de membri, pentru evaluare.' : 'Ai o idee de acțiune? Trimite-o consiliului.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToSection('proiecte')}
            className="w-full mt-4 min-h-10 py-3 btn-civic-primary text-sm font-semibold flex items-center justify-center gap-2"
            title={isAdmin ? 'Deschide registrul de evaluare propuneri' : 'Completează formularul de propunere proiect'}
          >
            {isAdmin ? 'Deschide propunerile' : 'Trimite o propunere'}
            <Send size={15} aria-hidden="true" />
          </button>
        </Card>

        {/* Club hours (admin) */}
        {isAdmin ? (
          <Card className="md:col-span-12 lg:col-span-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-[var(--line)] mb-4">
                <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                  Orele clubului
                </h3>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between gap-3 text-xs sm:text-sm mb-1.5 text-[color:var(--ink-soft)]">
                    <span>Țintă lunară: <span className="tabular-nums">{targetMonthlyHours} h</span></span>
                    <span className="text-[color:var(--ink)] font-semibold tabular-nums">{totalCombinedHours} h ({targetPercentage}%)</span>
                  </div>
                  <div
                    className="w-full h-2 bg-[var(--line)] rounded-[2px] overflow-hidden"
                    role="progressbar"
                    aria-valuenow={targetPercentage}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Progres față de ținta lunară"
                  >
                    <div className="h-full bg-[var(--rotary-blue)] transition-[width] duration-200" style={{ width: `${targetPercentage}%` }}></div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="py-2">
                    <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">{totalCombinedHours}</div>
                    <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1">ore, total club</div>
                  </div>
                  <div className="py-2 border-l border-[var(--line)]">
                    <div className="text-3xl sm:text-4xl font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">{totalCombinedProjects}</div>
                    <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1">proiecte</div>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        ) : null}

        {/* Top volunteers */}
        <Card className={`md:col-span-12 ${isAdmin ? 'lg:col-span-6' : 'lg:col-span-12'} flex flex-col justify-between`}>
          <div>
            <div className="flex justify-between items-center gap-3 pb-2 border-b border-[var(--line)] mb-1">
              <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                Cei mai activi voluntari
              </h3>
              <button
                onClick={() => onNavigateToSection('prezenta')}
                className="min-h-10 inline-flex items-center text-sm font-semibold text-[color:var(--rotary-blue)] hover:underline focus-ring shrink-0"
              >
                Toți voluntarii &rarr;
              </button>
            </div>

            <ol className="divide-y divide-[var(--line)]">
              {topVolunteers.map((m, index) => (
                <li
                  key={m.id}
                  className="py-2.5 flex items-center gap-3.5"
                >
                  <div className="w-6 text-center font-[family-name:var(--font-display)] font-semibold text-base tabular-nums text-[color:var(--ink-soft)]" aria-hidden="true">
                    {index + 1}
                  </div>

                  <img
                    src={m.avatar || fallbackAvatar(m.name)}
                    alt={m.name}
                    className="w-8 h-8 rounded-full object-cover border border-[var(--line)]"
                  />

                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-[color:var(--ink)] truncate">
                      {m.name}
                    </div>
                    <div className="text-xs text-[color:var(--ink-soft)] truncate">{m.boardPosition || (String(m.role).toLowerCase() === 'admin' ? 'Consiliul director' : 'Voluntar')}</div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-semibold text-sm tabular-nums text-[color:var(--ink)]">{m.stats?.hours || 0} h</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Card>

        {/* Member attendance carnet */}
        {!isAdmin && (
          <Card className="md:col-span-12 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-[var(--line)] mb-1">
                <h3 className="font-[family-name:var(--font-display)] font-semibold text-lg sm:text-xl text-[color:var(--ink)]">
                  Carnet de prezență
                </h3>
              </div>
              <dl className="o-ledger">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-sm leading-8 text-[color:var(--ink-soft)]">Prezență la acțiunile obligatorii</dt>
                  <dd className="text-2xl leading-8 font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {personalQualObj.rate}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-sm leading-8 text-[color:var(--ink-soft)]">Calificativ</dt>
                  <dd className="text-2xl leading-8 font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)]">
                    {personalQualObj.qualification}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-sm leading-8 text-[color:var(--ink-soft)]">Ore de voluntariat</dt>
                  <dd className="text-2xl leading-8 font-[family-name:var(--font-display)] font-semibold tabular-nums text-[color:var(--ink)]">
                    {personalHours}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-[color:var(--ink-soft)] mt-2">
                Calificativul se calculează din prezențe și absențele nemotivate.
              </p>
            </div>
            <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-3 pt-2 border-t border-[var(--line)] flex items-center justify-between gap-3">
              <span>Trimite cererile de învoire din timp.</span>
              <button
                onClick={() => onNavigateToSection('prezenta')}
                className="min-h-10 inline-flex items-center text-[color:var(--rotary-blue)] font-semibold hover:underline focus-ring shrink-0"
              >
                Cereri de învoire &rarr;
              </button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};



// 4. Calendar View (Interactive General Calendar for Payments)




// 7. General Payments History View (With Revert Action & Warning Modals)
const ViewPayments = ({ members, onUpdateMember, isAdmin }: { members: any[], onUpdateMember: (m: any) => void, isAdmin: boolean }) => {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [receiptToRevert, setReceiptToRevert] = useState<any | null>(null);

  useBodyScrollLock(!!receiptToRevert);

  useEffect(() => {
    setLoading(true);
    const fetchPayments = async () => {
      try {
        const { data, error } = await supabase
          .from('payments')
          .select('id, "memberId", "memberName", amount, month, "monthsCovered", date, "dateFormatted", status, "createdAt"')
          .order('date', { ascending: false });
        if (error) throw error;
        const list = (data || []).filter((p: any) => p.status !== 'Anulat');
        setPayments(list);
      } catch (err) {
        console.error("Failed to load payments via fetch", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPayments();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel('dashboard_payments')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          fetchPayments();
        }, 450);
      })
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, []);

  const handleConfirmRevert = async () => {
    if (!receiptToRevert) return;

    const member = members.find(m => m.id?.toString() === receiptToRevert.memberId?.toString());
    if (!member) {
      toast.error("Membrul nu a fost găsit în sistem.");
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
      toast.success(`Plata a fost anulată. Datoria membrului a fost restabilită.`);
    } catch (err) {
      console.error("Revert failed", err);
      toast.error("Eroare la anularea plății.");
    }
  };

  const filteredPayments = payments.filter(p => {
    const q = normalizeDiacritics(searchQuery);
    return !q ||
      normalizeDiacritics(p.memberName).includes(q) ||
      normalizeDiacritics(p.id).includes(q);
  });

  // Precompute the latest payment id per member once (same grouping + stable sort
  // as the previous per-row computation, so the result is identical).
  const latestPaymentIdByMember = useMemo(() => {
    const groups = new Map<string | undefined, any[]>();
    for (const p of payments) {
      const key: string | undefined = p.memberId?.toString();
      const group = groups.get(key);
      if (group) group.push(p);
      else groups.set(key, [p]);
    }
    const latest = new Map<string | undefined, any>();
    groups.forEach((group, key) => {
      const sorted = group.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      latest.set(key, sorted[0].id);
    });
    return latest;
  }, [payments]);

  // Helper to check if a payment is the latest for a specific user
  const isLatestPaymentForUser = (paymentId: string, memberId: string) => {
    const key: string | undefined = memberId?.toString();
    if (!latestPaymentIdByMember.has(key)) return false;
    return latestPaymentIdByMember.get(key) === paymentId;
  };

  return (
    <>
      <Card className="!p-6 md:!p-8 font-[family-name:var(--font-ui)]">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)]">Istoric încasări</h2>
          <div className="relative group w-full md:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)] group-focus-within:text-[color:var(--rotary-blue)] transition-colors" size={18} aria-hidden="true" />
            <input
              type="search"
              name="payments-search"
              aria-label="Caută chitanțe după membru sau ID"
              autoComplete="off"
              spellCheck={false}
              placeholder="Caută după membru…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full min-h-10 pl-11 pr-4 py-2.5 bg-[var(--paper)] border border-[var(--line)] rounded-[4px] text-sm text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors duration-150"
            />
          </div>
        </div>

        <div
          className="overflow-x-auto p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
          tabIndex={0}
          role="region"
          aria-label="Istoric chitanțe"
        >
          <Table className="min-w-[840px]">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="text-xs sm:text-sm py-3.5 px-4 font-semibold">Membru</TableHead>
                <TableHead scope="col" className="text-xs sm:text-sm py-3.5 px-4 font-semibold">Suma</TableHead>
                <TableHead scope="col" className="text-xs sm:text-sm py-3.5 px-4 font-semibold">Luna acoperită</TableHead>
                <TableHead scope="col" className="text-xs sm:text-sm py-3.5 px-4 font-semibold">Data și ora</TableHead>
                <TableHead scope="col" className="text-center text-xs sm:text-sm py-3.5 px-4 font-semibold">Semn. membru</TableHead>
                <TableHead scope="col" className="text-center text-xs sm:text-sm py-3.5 px-4 font-semibold">Semn. trezorier</TableHead>
                <TableHead scope="col" className="text-right text-xs sm:text-sm py-3.5 px-4 font-semibold">Acțiuni</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center p-10 text-[color:var(--ink-soft)] h-36 text-sm sm:text-base">
                    <span role="status">Se încarcă istoricul…</span>
                  </TableCell>
                </TableRow>
              ) : filteredPayments.length > 0 ? (
                filteredPayments.map((receipt) => {
                  const isCancelled = receipt.status === 'Anulat';
                  const canRevert = isAdmin && !isCancelled && isLatestPaymentForUser(receipt.id, receipt.memberId);

                  return (
                    <TableRow key={receipt.id} className={`group ${isCancelled ? 'opacity-50' : ''}`}>
                      <TableCell className="font-bold py-4 px-4">
                        <div className={isCancelled ? 'line-through text-[color:var(--ink-soft)] text-sm sm:text-base' : 'text-[color:var(--ink)] text-sm sm:text-base font-semibold'}>{receipt.memberName}</div>
                        <div className="text-xs text-[color:var(--ink-soft)] tabular-nums mt-0.5">{receipt.id}</div>
                      </TableCell>
                      <TableCell className={`font-semibold tabular-nums py-4 px-4 text-sm sm:text-base ${isCancelled ? 'text-[color:var(--ink-soft)] line-through' : 'text-[color:var(--ink)]'}`}>
                        {receipt.amount}&nbsp;lei
                      </TableCell>
                      <TableCell className={`py-4 px-4 text-xs sm:text-sm ${isCancelled ? 'line-through text-[color:var(--ink-soft)]' : 'text-[color:var(--ink)]'}`}>
                        {receipt.month || (receipt.monthsCovered && receipt.monthsCovered.join(', '))}
                      </TableCell>
                      <TableCell className="text-[color:var(--ink-soft)] text-xs sm:text-sm tabular-nums py-4 px-4">
                        {receipt.dateFormatted || formatRomaniaDateTime(receipt.date, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </TableCell>
                      <TableCell className="text-center py-4 px-4">
                        <LazySignature paymentId={receipt.id} field="memberSignature" src={receipt.memberSignature} alt="Semnătură membru" className="h-9 w-20 object-contain mx-auto mix-blend-multiply dark:invert dark:mix-blend-screen" fallback={<span className="text-xs text-[color:var(--ink-soft)] block text-center">-</span>} />
                      </TableCell>
                      <TableCell className="text-center py-4 px-4">
                        <LazySignature paymentId={receipt.id} field="treasurerSignature" src={receipt.treasurerSignature} alt="Semnătură trezorier" className="h-9 w-20 object-contain mx-auto mix-blend-multiply dark:invert dark:mix-blend-screen" fallback={<span className="text-xs text-[color:var(--ink-soft)] block text-center">-</span>} />
                      </TableCell>
                      <TableCell className="text-right py-4 px-4">
                        {canRevert && (
                          <button
                            type="button"
                            onClick={() => setReceiptToRevert(receipt)}
                            aria-label={`Anulează chitanța ${receipt.id}${receipt.memberName ? ` (${receipt.memberName})` : ''}`}
                            className="min-w-10 min-h-10 inline-flex items-center justify-center p-2 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] rounded-[4px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bad)]"
                            title="Anulează plata (doar ultima plată a membrului)"
                          >
                            <RotateCcw size={17} aria-hidden="true" />
                          </button>
                        )}
                        {!canRevert && isAdmin && !isCancelled && (
                          <button
                            type="button"
                            disabled
                            aria-label="Anulare indisponibilă: doar ultima plată a unui utilizator poate fi anulată"
                            className="min-w-10 min-h-10 inline-flex items-center justify-center p-2 text-[color:var(--ink-soft)] opacity-40 rounded-[4px] cursor-not-allowed"
                            title="Doar ultima plată a unui utilizator poate fi anulată"
                          >
                            <RotateCcw size={17} aria-hidden="true" />
                          </button>
                        )}
                        {isCancelled && (
                           <span className="text-xs font-semibold text-[color:var(--bad)]">Anulat</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center p-10 text-[color:var(--ink-soft)] h-36 text-sm sm:text-base">
                    Nicio tranzacție înregistrată.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Revert Warning Modal */}
      <AnimatePresence>
        {receiptToRevert && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-[rgba(16,29,52,0.55)]"
              onClick={() => setReceiptToRevert(null)}
            />
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: easeOut }}
              className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] sm:max-h-[88vh] overflow-y-auto overscroll-contain bg-[var(--paper-card)] text-[color:var(--ink)] rounded-[6px] p-5 sm:p-8 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] border border-[var(--line)] z-10 touch-pan-y"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="flex items-center gap-3 mb-4">
                <AlertCircle size={22} className="text-[color:var(--bad)] shrink-0" aria-hidden="true" />
                <h3 className="text-lg sm:text-xl font-[family-name:var(--font-display)] font-semibold">Anulezi plata?</h3>
              </div>

              <p className="text-sm text-[color:var(--ink-soft)] leading-relaxed mb-6">
                Suma de <span className="font-semibold tabular-nums text-[color:var(--ink)]">{receiptToRevert.amount} lei</span> se adaugă înapoi la datoria membrului <span className="font-semibold text-[color:var(--ink)]">{receiptToRevert.memberName}</span>.
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setReceiptToRevert(null)}
                  className="flex-1 min-h-10 py-2 btn-civic-secondary text-sm font-semibold cursor-pointer"
                >
                  Nu, renunță
                </button>
                <button
                  onClick={handleConfirmRevert}
                  className="flex-1 min-h-10 py-2 btn-civic-danger text-sm font-semibold cursor-pointer"
                >
                  Da, anulează plata
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};


// 9. Reports View
interface ViewReportsProps {
  members: any[];
}

const ViewReports = ({ members }: ViewReportsProps) => {
  const [selectedMonth, setSelectedMonth] = useState('Iunie');
  const [selectedYear, setSelectedYear] = useState('2026');
  const [isExporting, setIsExporting] = useState(false);
  const [showWarning, setShowWarning] = useState(false);

  useBodyScrollLock(showWarning);

  const LUNI_DISPONIBILE = ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie'];

  const handleExportClick = async () => {
    setIsExporting(true);
    try {
      const allCotizanti = members.filter(m => m && m.name && m.name.trim() !== '');

      const allPayments = await fetchAllTreasuryPayments();

      const targetMonthNorm = selectedMonth.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
      const targetYearStr = selectedYear;

      let missingCount = 0;
      allCotizanti.forEach(m => {
        const memIdNorm = m.id ? String(m.id).toLowerCase() : '';
        const memNameNorm = m.name ? m.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() : '';

        const hasPaid = allPayments.some((p: any) => {
          const pMemId = p.memberId ? String(p.memberId).toLowerCase() : '';
          const pMemName = p.memberName ? p.memberName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() : '';
          const pMonth = p.month ? p.month.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() : '';

          const isMemberMatch = (pMemId && pMemId === memIdNorm) || (pMemName && pMemName === memNameNorm);
          const isMonthMatch = pMonth.includes(targetMonthNorm) && pMonth.includes(targetYearStr);
          return isMemberMatch && isMonthMatch;
        });

        if (!hasPaid) {
          missingCount++;
        }
      });

      if (missingCount > 0) {
        setShowWarning(true);
        setIsExporting(false);
        return;
      }

      await proceedExport();
    } catch (err) {
      console.error(err);
      toast.error("Eroare la verificarea plăților.");
      setIsExporting(false);
    }
  };

  const proceedExport = async () => {
    setShowWarning(false);
    setIsExporting(true);
    try {
      const { generateTreasuryPDF } = await import('../../utils/pdfGenerator');
      await generateTreasuryPDF({
        members,
        month: selectedMonth,
        year: selectedYear
      });
      toast.success("Raportul a fost descărcat cu succes!");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Eroare la generarea raportului.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Card className="!p-6 md:!p-8 font-[family-name:var(--font-ui)]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl md:text-3xl font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)]">
            Rapoarte
          </h2>
          <p className="text-sm text-[color:var(--ink-soft)] mt-1">
            Exporturi PDF din datele platformei.
          </p>
        </div>
      </div>

      {/* Warning Modal */}
      <AnimatePresence>
        {showWarning && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-[rgba(16,29,52,0.55)]"
              onClick={() => setShowWarning(false)}
            />

            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: easeOut }}
              className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] sm:max-h-[88vh] overflow-y-auto overscroll-contain bg-[var(--paper-card)] text-[color:var(--ink)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-5 sm:p-8 z-10 border border-[var(--line)] touch-pan-y"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="flex items-center gap-3 mb-4">
                <AlertCircle size={22} className="text-[color:var(--warn)] shrink-0" aria-hidden="true" />
                <h3 className="text-lg sm:text-xl font-[family-name:var(--font-display)] font-semibold">Cotizații neachitate</h3>
              </div>

              <p className="text-sm text-[color:var(--ink-soft)] leading-relaxed mb-6">
                Nu toți membrii au plătit cotizația pentru <span className="font-semibold text-[color:var(--ink)]">{selectedMonth} {selectedYear}</span>. În PDF, semnăturile lor vor rămâne goale. Continui exportul?
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowWarning(false)}
                  className="flex-1 min-h-10 py-2.5 btn-civic-secondary text-sm font-semibold"
                >
                  Anulează
                </button>
                <button
                  onClick={proceedExport}
                  className="flex-1 min-h-10 py-2.5 btn-civic-primary text-sm font-semibold"
                >
                  Continuă exportul
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card: Balanță Analitică */}
        <div className="p-5 sm:p-6 border border-[var(--line)] bg-[var(--paper)] rounded-[6px] flex flex-col items-start gap-4">
          <div className="w-10 h-10 flex items-center justify-center text-[color:var(--ink-soft)]" aria-hidden="true">
            <CreditCard size={19} />
          </div>
          <div className="w-full">
            <h4 className="font-semibold text-lg sm:text-xl mb-1 font-[family-name:var(--font-display)] text-[color:var(--ink)]">Balanța cotizațiilor</h4>
            <p className="text-sm text-[color:var(--ink-soft)] mb-4">Plățile din luna aleasă, cu semnături, într-un tabel PDF.</p>

            <div className="flex gap-2 mb-4 w-full">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Luna raportului"
                className="flex-1 min-h-10 p-2.5 border border-[var(--line)] rounded-[4px] text-sm font-semibold focus:outline-none focus:border-[color:var(--rotary-blue)] bg-[var(--paper-card)] text-[color:var(--ink)] cursor-pointer"
              >
                {LUNI_DISPONIBILE.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label="Anul raportului"
                className="min-h-10 p-2.5 border border-[var(--line)] rounded-[4px] text-sm font-semibold tabular-nums focus:outline-none focus:border-[color:var(--rotary-blue)] bg-[var(--paper-card)] text-[color:var(--ink)] cursor-pointer"
              >
                <option value="2026">2026</option>
                <option value="2027">2027</option>
              </select>
            </div>
          </div>

          <button
            onClick={handleExportClick}
            disabled={isExporting}
            className={`mt-auto w-full min-h-10 py-3 btn-civic-primary text-sm font-semibold flex items-center justify-center gap-2 ${
              isExporting ? 'opacity-50 cursor-wait' : ''
            }`}
          >
            {isExporting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                Se generează…
              </>
            ) : (
              <>
                <Download size={15} aria-hidden="true" /> Generează PDF
              </>
            )}
          </button>
        </div>

        {/* Alte card-uri in viitor */}
        {[
          { title: 'Raport de prezență', desc: 'Calificativele lunare ale tuturor membrilor. În curând.' },
          { title: 'Fișa proiectelor', desc: 'Stadiul proiectelor interne. În curând.' }
        ].map(r => (
          <div key={r.title} className="p-5 sm:p-6 border border-dashed border-[var(--line)] rounded-[6px] flex flex-col items-start gap-4 opacity-60 cursor-not-allowed">
            <div className="w-10 h-10 text-[color:var(--ink-soft)] flex items-center justify-center" aria-hidden="true"><FileText size={19} /></div>
            <div>
              <h4 className="font-semibold text-lg mb-1 font-[family-name:var(--font-display)] text-[color:var(--ink)]">{r.title}</h4>
              <p className="text-sm text-[color:var(--ink-soft)]">{r.desc}</p>
            </div>
            <button disabled className="mt-auto min-h-10 flex items-center gap-2 text-sm font-semibold text-[color:var(--ink-soft)]">
              <Download size={14} aria-hidden="true" /> Indisponibil
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
};

// 10. My Profile View
interface ViewProfileProps {
  currentUserObj: any;
  onUpdateMember: (m: any) => void;
  members?: any[];
}

const ViewProfile = ({ currentUserObj, onUpdateMember }: ViewProfileProps) => {
  const effectiveUser = useMemo(() => {
    return currentUserObj || {
      id: 'M058',
      name: 'Administrator Sistem',
      username: 'admin',
      role: 'admin',
      boardPosition: 'Administrator Master',
      status: 'active',
      presences: 0,
      excusedAbsences: 0,
      unexcusedAbsences: 0,
      totalPaid: 0,
      joinDate: '2026-01-01T00:00:00Z',
      nickname: 'Admin Master',
      avatar: ''
    };
  }, [currentUserObj]);

  const [nickname, setNickname] = useState(effectiveUser.nickname || '');
  const [avatar, setAvatar] = useState(effectiveUser.avatar || '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fieldIdPrefix = useId();
  const avatarUrlId = `${fieldIdPrefix}-avatar-url`;
  const nicknameId = `${fieldIdPrefix}-nickname`;
  const passwordGroupLabelId = `${fieldIdPrefix}-password-label`;
  const oldPasswordId = `${fieldIdPrefix}-old-password`;
  const newPasswordId = `${fieldIdPrefix}-new-password`;
  const newPasswordHintId = `${fieldIdPrefix}-new-password-hint`;
  const usernameId = `${fieldIdPrefix}-username`;
  const [tempImageSrc, setTempImageSrc] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useBodyScrollLock(!!tempImageSrc);

  // Sync state if effectiveUser updates
  useEffect(() => {
    if (effectiveUser) {
      setNickname(effectiveUser.nickname || '');
      setAvatar(effectiveUser.avatar || '');
      setOldPassword('');
      setNewPassword('');
    }
  }, [effectiveUser]);

  // Calculate Attendance Qualification
  const presences = effectiveUser.presences || 0;
  const excused = effectiveUser.excusedAbsences || 0;
  const unexcused = effectiveUser.unexcusedAbsences || 0;
  const { rate, qualification, percentage } = calculateQualification(presences, excused, unexcused, effectiveUser.status, effectiveUser.role);

  // Generate Member Ledger for Finance
  const ledger = generateMemberLedger(effectiveUser.joinDate || '2026-01-01T00:00:00Z', effectiveUser.totalPaid || 0);
  const debt = calculateDebt(effectiveUser.joinDate || '2026-01-01T00:00:00Z', effectiveUser.totalPaid || 0);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX - cropOffsetX, y: e.clientY - cropOffsetY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setCropOffsetX(e.clientX - dragStart.x);
    setCropOffsetY(e.clientY - dragStart.y);
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    setIsDragging(true);
    setDragStart({ x: touch.clientX - cropOffsetX, y: touch.clientY - cropOffsetY });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    if (!touch) return;
    setCropOffsetX(touch.clientX - dragStart.x);
    setCropOffsetY(touch.clientY - dragStart.y);
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Up to 15MB file allowed for camera/phone photos
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Fișierul este prea mare! Te rugăm să alegi o imagine sub 15MB.");
      return;
    }

    try {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setTempImageSrc(reader.result);
          setCropZoom(1);
          setCropOffsetX(0);
          setCropOffsetY(0);
        }
      };
      reader.onerror = () => {
        toast.error("Eroare la citirea fișierului de imagine.");
      };
      reader.readAsDataURL(file);
    } catch (err) {
      toast.error("Eroare la încărcarea imaginii.");
    }
  };

  const handleApplyCrop = () => {
    if (!tempImageSrc) return;
    const img = new Image();
    img.onload = () => {
      // Create a 200x200 canvas matching the preview viewport size
      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 200;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Draw background
      ctx.fillStyle = '#FAF9F5';
      ctx.fillRect(0, 0, 200, 200);

      // Cover scaling math (matches object-fit: cover)
      let drawWidth = 200;
      let drawHeight = 200;
      if (img.width > img.height) {
        drawWidth = (img.width / img.height) * 200;
      } else {
        drawHeight = (img.height / img.width) * 200;
      }
      const xOffset = (200 - drawWidth) / 2;
      const yOffset = (200 - drawHeight) / 2;

      // Apply transformations exactly like CSS: translate, then scale from center
      ctx.translate(100, 100);
      ctx.translate(cropOffsetX, cropOffsetY);
      ctx.scale(cropZoom, cropZoom);
      ctx.translate(-100, -100);

      ctx.drawImage(img, xOffset, yOffset, drawWidth, drawHeight);

      // Now scale the 200x200 crop down to 192x192 to optimize storage
      const outCanvas = document.createElement('canvas');
      outCanvas.width = 192;
      outCanvas.height = 192;
      const outCtx = outCanvas.getContext('2d');
      if (outCtx) {
        outCtx.drawImage(canvas, 0, 0, 200, 200, 0, 0, 192, 192);
      }

      const dataUrl = outCanvas.toDataURL('image/jpeg', 0.82);
      setAvatar(dataUrl);
      setTempImageSrc(null);
      toast.success("Poza a fost decupată. Apasă „Salvează modificările” ca s-o păstrezi.");
    };
    img.onerror = () => {
      toast.error("Eroare la procesarea imaginii.");
    };
    img.src = tempImageSrc;
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Dacă s-a introdus o parolă nouă, o actualizăm prin funcția securizată RPC change_member_password
      if (newPassword && newPassword.trim().length > 0) {
        if (!oldPassword || oldPassword.trim().length === 0) {
          toast.error("Te rugăm să introduci parola actuală pentru a putea seta una nouă.");
          setIsSaving(false);
          return;
        }

        if (newPassword.trim().length < 8) {
          toast.error("Noua parolă trebuie să aibă cel puțin 8 caractere.");
          setIsSaving(false);
          return;
        }

        const { data: passRes, error: passErr } = await supabase.rpc('change_member_password', {
          p_member_id: effectiveUser.id,
          p_old_password: oldPassword.trim(),
          p_new_password: newPassword.trim()
        });

        if (passErr || (passRes && !passRes.success)) {
          toast.error(passRes?.error || passErr?.message || "Parola actuală este incorectă.");
          setIsSaving(false);
          return;
        } else {
          toast.success("Parola a fost actualizată cu succes!");
          setOldPassword('');
          setNewPassword('');
        }
      }

      const updated = {
        ...effectiveUser,
        nickname,
        avatar,
      };

      // Scriem doar câmpurile de profil în tabela members
      await updateMemberFields(effectiveUser.id, { nickname, avatar });
      onUpdateMember(updated);
      toast.success("Profilul a fost salvat cu succes!");
    } catch (err: any) {
      console.error(err);
      toast.error("Eroare la salvarea profilului.");
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = 'w-full min-h-10 px-4 py-2.5 bg-[var(--paper)] border border-[var(--line)] rounded-[4px] text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] text-sm focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors duration-150';
  const labelClass = 'block text-sm font-medium text-[color:var(--ink)]';
  const sectionHeadClass = 'text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-4';
  const stampVariant =
    qualification === 'Maxim' || qualification === 'Excelent' ? 'o-stamp--ok'
    : qualification === 'Critic' ? 'o-stamp--bad'
    : qualification === 'Satisfăcător' ? 'o-stamp--gold'
    : '';

  return (
    <div className="w-full space-y-8 max-w-7xl mx-auto font-[family-name:var(--font-ui)] text-[color:var(--ink)]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Left column: profile settings */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="h-full">
            <h3 className="text-xl sm:text-2xl font-semibold mb-6 border-b border-[var(--line)] pb-3 font-[family-name:var(--font-display)] text-[color:var(--ink)]">
              Profilul tău
            </h3>

            <div className="space-y-6">
              {/* Profile photo */}
              <div className="flex flex-col items-center gap-4 pb-6 border-b border-[var(--line)]">
                <div
                  className="relative group cursor-pointer rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--paper-card)]"
                  onClick={() => document.getElementById('avatar-file-input')?.click()}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      document.getElementById('avatar-file-input')?.click();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label="Alege o fotografie de profil nouă"
                  title="Apasă pentru a alege o poză nouă"
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt="Fotografie de profil"
                      width={96}
                      height={96}
                      className="w-24 h-24 rounded-[4px] object-cover border border-[var(--line)]"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-[4px] bg-[var(--ink)] text-[color:var(--paper)] flex items-center justify-center font-semibold text-4xl uppercase font-[family-name:var(--font-display)]">
                      {currentUserObj?.name ? currentUserObj.name.charAt(0) : 'U'}
                    </div>
                  )}
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center bg-[rgba(16,29,52,0.6)] text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 rounded-[4px] transition-opacity duration-150"
                    aria-hidden="true"
                  >
                    <Upload size={22} className="mb-1" aria-hidden="true" />
                    <span className="text-xs font-semibold">Schimbă</span>
                  </div>
                  <input
                    id="avatar-file-input"
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                    onClick={(e) => {
                      (e.target as HTMLInputElement).value = '';
                    }}
                  />
                </div>

                {/* Upload / remove */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => document.getElementById('avatar-file-input')?.click()}
                    className="btn-civic-secondary min-h-10 px-3 py-1.5 rounded-[4px] font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={14} aria-hidden="true" /> Încarcă o poză
                  </button>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar('')}
                      className="min-h-10 px-3 py-1.5 rounded-[4px] text-[color:var(--bad)] font-semibold text-sm hover:underline transition-colors duration-150 cursor-pointer focus-ring"
                    >
                      Șterge
                    </button>
                  )}
                </div>

                <div className="w-full space-y-1.5">
                  <label htmlFor={avatarUrlId} className="block text-sm text-[color:var(--ink-soft)] text-center">
                    Sau lipește linkul unei poze (URL)
                  </label>
                  <input
                    id={avatarUrlId}
                    name="avatar-url"
                    type="url"
                    inputMode="url"
                    spellCheck={false}
                    autoComplete="off"
                    value={avatar}
                    onChange={e => setAvatar(e.target.value)}
                    placeholder="https://exemplu.ro/poza.jpg"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Nickname */}
              <div className="space-y-1.5">
                <label htmlFor={nicknameId} className={labelClass}>Poreclă</label>
                <input
                  id={nicknameId}
                  name="nickname"
                  autoComplete="nickname"
                  type="text"
                  value={nickname}
                  onChange={e => setNickname(e.target.value)}
                  placeholder="Ex: Poreclă"
                  className={inputClass}
                />
              </div>

              {/* Password change */}
              <div className="space-y-2">
                <label id={passwordGroupLabelId} htmlFor={oldPasswordId} className={labelClass}>
                  Schimbă parola <span className="font-normal text-[color:var(--ink-soft)]">(opțional)</span>
                </label>
                <div className="space-y-2" role="group" aria-labelledby={passwordGroupLabelId}>
                  <input
                    id={oldPasswordId}
                    name="current-password"
                    autoComplete="current-password"
                    aria-label="Parola actuală"
                    type="password"
                    value={oldPassword}
                    onChange={e => setOldPassword(e.target.value)}
                    placeholder="Parola actuală"
                    className={inputClass}
                  />
                  <div className="relative">
                    <input
                      id={newPasswordId}
                      name="new-password"
                      autoComplete="new-password"
                      aria-label="Parola nouă"
                      aria-describedby={newPasswordHintId}
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="Parola nouă"
                      className={`${inputClass} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Arată parola"
                      aria-pressed={showPassword}
                      aria-controls={newPasswordId}
                      title={showPassword ? 'Ascunde parola' : 'Arată parola'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] transition-colors duration-150 cursor-pointer rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
                    >
                      {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                  </div>
                  <p id={newPasswordHintId} className="text-xs text-[color:var(--ink-soft)]">
                    Parola nouă are minim 8 caractere. Pentru schimbare e nevoie și de cea actuală.
                  </p>
                </div>
              </div>

              {/* Username */}
              <div className="space-y-1.5">
                <label htmlFor={usernameId} className={labelClass}>Nume de utilizator</label>
                <input
                  id={usernameId}
                  name="username"
                  autoComplete="username"
                  type="text"
                  value={effectiveUser.username}
                  readOnly
                  className="w-full min-h-10 px-4 py-2.5 bg-transparent border border-dashed border-[var(--line)] rounded-[4px] text-[color:var(--ink-soft)] text-sm cursor-not-allowed"
                />
              </div>

              {/* Save */}
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                aria-busy={isSaving}
                className="w-full min-h-10 py-2.5 btn-civic-primary font-semibold flex items-center justify-center gap-2 rounded-[4px] text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--paper-card)]"
              >
                {isSaving ? 'Se salvează…' : 'Salvează modificările'}
              </button>
            </div>
          </Card>
        </div>

        {/* Right column: member record */}
        <div className="lg:col-span-7 space-y-6">

          {/* Identity */}
          <Card>
            <div className="flex flex-col md:flex-row items-center gap-6">
              {(avatar || effectiveUser.photo_url || effectiveUser.photoUrl) ? (
                <img
                  src={avatar || effectiveUser.photo_url || effectiveUser.photoUrl}
                  alt="Fotografie de profil"
                  width={80}
                  height={80}
                  className="w-20 h-20 rounded-[4px] object-cover border border-[var(--line)]"
                />
              ) : (
                <div className="w-20 h-20 rounded-[4px] bg-[var(--ink)] text-[color:var(--paper)] flex items-center justify-center font-semibold text-3xl uppercase font-[family-name:var(--font-display)]">
                  {effectiveUser.name.charAt(0)}
                </div>
              )}
              <div className="text-center md:text-left flex-1">
                <h2 className="text-2xl sm:text-3xl font-semibold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-display)]">{effectiveUser.name}</h2>
                <p className="text-sm text-[color:var(--ink-soft)]">
                  {effectiveUser.role === 'admin' ? 'Consiliul director' : 'Voluntar'}
                  {effectiveUser.boardPosition && <> · {effectiveUser.boardPosition}</>}
                  {' · '}
                  <span className={`font-semibold ${effectiveUser.status === 'passive' ? 'text-[color:var(--warn)]' : 'text-[color:var(--ok)]'}`}>
                    {effectiveUser.status === 'passive' ? 'Pasiv' : 'Activ'}
                  </span>
                </p>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

            {/* Volunteering */}
            <Card>
              <h4 className={sectionHeadClass}>
                Voluntariat
              </h4>
              <div className="grid grid-cols-2 mb-4">
                <div className="pr-4">
                  <span className="text-sm text-[color:var(--ink-soft)] block mb-1">Ore</span>
                  <div className="text-3xl sm:text-4xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">
                    {effectiveUser.stats?.hours || 0}
                  </div>
                </div>
                <div className="pl-4 border-l border-[var(--line)]">
                  <span className="text-sm text-[color:var(--ink-soft)] block mb-1">Proiecte</span>
                  <div className="text-3xl sm:text-4xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">
                    {effectiveUser.stats?.projects || 0}
                  </div>
                </div>
              </div>
              <p className="text-xs text-[color:var(--ink-soft)] leading-relaxed">
                Orele și proiectele se confirmă la fiecare eveniment și ședință.
              </p>
            </Card>

            {/* Attendance */}
            <Card>
              <h4 className={sectionHeadClass}>
                Prezență
              </h4>
              <div className="flex items-center gap-4 mb-3">
                <div className="text-3xl sm:text-4xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">{rate}</div>
                <span className={`o-stamp ${stampVariant}`} aria-label={`Calificativ: ${qualification}`}>
                  {qualification}
                </span>
              </div>

              {effectiveUser.status !== 'passive' && (
                <div
                  className="w-full h-2 bg-[var(--line)] rounded-[2px] overflow-hidden mb-4"
                  role="progressbar"
                  aria-valuenow={Math.round(percentage)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Rata de prezență"
                >
                  <div className="h-full bg-[var(--rotary-blue)] transition-[width] duration-200" style={{ width: `${percentage}%` }} />
                </div>
              )}

              <div className="grid grid-cols-3 text-center tabular-nums divide-x divide-[var(--line)]">
                <div className="py-1">
                  <div className="text-xs text-[color:var(--ink-soft)]">Prezențe</div>
                  <div className="font-semibold text-lg text-[color:var(--ink)] mt-0.5">{presences}</div>
                </div>
                <div className="py-1">
                  <div className="text-xs text-[color:var(--ink-soft)]">Motivate</div>
                  <div className="font-semibold text-lg text-[color:var(--ink)] mt-0.5">{excused}</div>
                </div>
                <div className="py-1">
                  <div className="text-xs text-[color:var(--ink-soft)]">Nemotivate</div>
                  <div className={`font-semibold text-lg mt-0.5 ${unexcused > 0 ? 'text-[color:var(--bad)]' : 'text-[color:var(--ink)]'}`}>{unexcused}</div>
                </div>
              </div>
            </Card>

          </div>

          {/* Dues ledger */}
          <Card>
            <h4 className={sectionHeadClass}>
              Cotizații
            </h4>

            <dl className="grid grid-cols-1 md:grid-cols-3 gap-y-3 mb-5 md:divide-x divide-[var(--line)]">
              <div className="md:pr-4">
                <dt className="text-sm text-[color:var(--ink-soft)]">Total plătit</dt>
                <dd className="text-2xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums mt-0.5">{effectiveUser.totalPaid || 0} RON</dd>
              </div>
              <div className="md:px-4">
                <dt className="text-sm text-[color:var(--ink-soft)]">Datorie curentă</dt>
                <dd className={`text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums mt-0.5 ${debt > 0 ? 'text-[color:var(--bad)]' : 'text-[color:var(--ink)]'}`}>
                  {debt} RON
                </dd>
              </div>
              <div className="md:pl-4">
                <dt className="text-sm text-[color:var(--ink-soft)]">Stare</dt>
                <dd className="text-base font-semibold mt-1.5">
                  {debt === 0 ? (
                    <span className="text-[color:var(--ok)]">La zi</span>
                  ) : (
                    <span className="text-[color:var(--bad)]">Restanțier</span>
                  )}
                </dd>
              </div>
            </dl>

            {/* Months */}
            <div>
              <div className="text-sm font-medium text-[color:var(--ink)] mb-2.5">Plăți pe luni</div>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {ledger.map((m, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-[4px] border border-[var(--line)] text-center text-xs flex flex-col justify-between"
                  >
                    <span className="text-xs text-[color:var(--ink-soft)] tabular-nums">{m.shortName} {m.year}</span>
                    <span className={`font-semibold mt-1 text-xs ${m.status === 'Achitat' ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}`}>{m.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>

        </div>

      </div>

      {/* Cropper modal */}
      {tempImageSrc && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
          <div
            className="fixed inset-0 bg-[rgba(16,29,52,0.55)]"
            onClick={() => setTempImageSrc(null)}
          />
          <div
            className="relative bg-[var(--paper-card)] text-[color:var(--ink)] rounded-[6px] p-5 sm:p-6 max-w-md w-full max-h-[calc(100dvh-2rem)] sm:max-h-[90vh] overflow-y-auto overscroll-contain border border-[var(--line)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] flex flex-col items-center z-10 touch-pan-y"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <h3 className="text-xl font-semibold mb-4 font-[family-name:var(--font-display)]">Ajustează poza</h3>

            {/* Crop viewport */}
            <div
              className="w-[200px] h-[200px] overflow-hidden rounded-[4px] relative bg-black border border-[var(--line)] mb-6 cursor-move select-none touch-none"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <img
                src={tempImageSrc}
                alt="Previzualizare decupare"
                draggable="false"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: `translate(${cropOffsetX}px, ${cropOffsetY}px) scale(${cropZoom})`,
                  transformOrigin: 'center',
                  pointerEvents: 'none'
                }}
              />
            </div>

            {/* Controls */}
            <div className="w-full space-y-4 mb-6">
              <div className="space-y-1">
                <div className="flex justify-between text-sm font-medium text-[color:var(--ink)]">
                  <span>Zoom</span>
                  <span className="tabular-nums text-[color:var(--ink-soft)]">{Math.round(cropZoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={cropZoom}
                  onChange={e => setCropZoom(parseFloat(e.target.value))}
                  aria-label="Zoom"
                  className="w-full h-1.5 bg-[var(--line)] rounded-[2px] appearance-none cursor-pointer accent-[color:var(--rotary-blue)]"
                />
              </div>
              <p className="text-xs text-center text-[color:var(--ink-soft)]">Trage imaginea ca s-o centrezi.</p>
            </div>

            {/* Buttons */}
            <div className="flex gap-3 w-full">
              <button
                onClick={() => setTempImageSrc(null)}
                className="flex-1 min-h-10 py-2.5 btn-civic-secondary text-sm font-semibold"
              >
                Renunță
              </button>
              <button
                onClick={handleApplyCrop}
                className="flex-1 min-h-10 py-2.5 btn-civic-primary text-sm font-semibold"
              >
                Aplică
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==========================================
// MEMBER ALERTS (cotizație restantă / eveniment apropiat)
// ==========================================
interface MemberAlert { id: string; kind: 'debt' | 'event'; message: string; }

function useMemberAlerts(currentUserObj: any, events: any[], isAdmin: boolean): MemberAlert[] {
  return useMemo(() => {
    if (isAdmin || !currentUserObj) return [];
    const alerts: MemberAlert[] = [];

    const debt = calculateDebt(currentUserObj.joinDate, currentUserObj.totalPaid || 0);
    if (debt > 0) {
      alerts.push({
        id: 'debt',
        kind: 'debt',
        message: `Ai o restanță de ${debt} RON la cotizație.`,
      });
    }

    const now = Date.now();
    const sevenDaysFromNow = now + 7 * 24 * 60 * 60 * 1000;
    const nextEvent = (events || [])
      .filter((e: any) => e?.date && !e.attendanceClosed)
      .map((e: any) => ({ ...e, ts: getRomaniaDateTimeMs(e.date, e.time) }))
      .filter((e: any) => e.ts >= now && e.ts <= sevenDaysFromNow)
      .sort((a: any, b: any) => a.ts - b.ts)[0];

    if (nextEvent) {
      const dateLabel = formatRomaniaDate(nextEvent.ts, { weekday: 'long', day: 'numeric', month: 'long' });
      alerts.push({
        id: `event-${nextEvent.id}`,
        kind: 'event',
        message: `Urmează „${nextEvent.title}”, ${dateLabel}${nextEvent.time ? ` la ${nextEvent.time}` : ''}.`,
      });
    }

    return alerts;
  }, [currentUserObj, events, isAdmin]);
}

function MemberAlertsBar({ alerts, dismissedIds, onDismiss }: { alerts: MemberAlert[]; dismissedIds: string[]; onDismiss: (id: string) => void }) {
  const visible = alerts.filter(a => !dismissedIds.includes(a.id));
  if (visible.length === 0) return null;

  return (
    <div className="px-6 md:px-8 pt-6 space-y-2 relative z-10">
      {visible.map(a => (
        <div key={a.id} role="status" className="relative flex items-center gap-3 py-1.5 pl-4 pr-1.5 rounded-[6px] bg-[var(--paper-card)] border border-[var(--line)] font-[family-name:var(--font-ui)]">
          {a.kind === 'debt' ? <CreditCard size={16} className="shrink-0 text-[color:var(--warn)]" aria-hidden="true" /> : <CalendarIcon size={16} className="shrink-0 text-[color:var(--rotary-blue)]" aria-hidden="true" />}
          <span className="flex-1 text-sm font-medium text-[color:var(--ink)]">{a.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(a.id)}
            aria-label="Închide anunțul"
            className="w-10 h-10 inline-flex items-center justify-center rounded-[4px] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] transition-colors duration-150 shrink-0 focus-ring"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ==========================================
// MAIN DASHBOARD COMPONENT
// ==========================================
export function Dashboard({ username, currentMember, currentMemberId, onLogout }: DashboardProps) {
  const [activeSection, setActiveSection] = useState('dashboard');
  const [members, setMembers] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [unreadPitchesCount, setUnreadPitchesCount] = useState(0);
  const [preselectedEventIdForExcuse, setPreselectedEventIdForExcuse] = useState<string | undefined>(undefined);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [updateModalInitialTab, setUpdateModalInitialTab] = useState<'current' | 'all'>('current');
  const [membersViewSeed, setMembersViewSeed] = useState<{ search?: string; memberId?: string }>({});
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return (localStorage.getItem('adminThemeMode') as 'dark' | 'light') || 'dark';
    } catch {
      return 'dark';
    }
  });

  // First Login Ever Check: Automatically trigger tutorial if user has 0 logins or unseen tutorial
  useEffect(() => {
    if (!members || members.length === 0) return;
    const currentMemberObj = members.find(m => m.username?.toLowerCase() === username.toLowerCase());
    const localKey = `tutorial_seen_v3_${username.toLowerCase()}`;
    const alreadySeenLocally = localStorage.getItem(localKey);

    if (currentMemberObj) {
      if ((currentMemberObj.login_count === 0 || !currentMemberObj.has_seen_tutorial) && !alreadySeenLocally) {
        setIsTutorialOpen(true);
      }
    }
  }, [members, username]);

  // First Login per Version Check: Automatically trigger "What's New" modal on first login after update
  useEffect(() => {
    if (!username) return;
    const versionSeenKey = `camena_update_seen_v_${APP_VERSION}_${username.toLowerCase()}`;
    const alreadySeenThisVersion = localStorage.getItem(versionSeenKey) === 'true';

    // Wait until tutorial completes if tutorial is currently showing
    if (alreadySeenThisVersion || isTutorialOpen) {
      return;
    }

    // Update modal disabled on login
    localStorage.setItem(versionSeenKey, 'true');
  }, [username, isTutorialOpen]);

  const handleCloseUpdateModal = () => {
    setIsUpdateModalOpen(false);
    if (username) {
      const versionSeenKey = `camena_update_seen_v_${APP_VERSION}_${username.toLowerCase()}`;
      localStorage.setItem(versionSeenKey, 'true');
    }
  };

  const handleOpenUpdateLog = (tab: 'current' | 'all' = 'all') => {
    setUpdateModalInitialTab(tab);
    setIsUpdateModalOpen(true);
  };

  // Auto-close mobile sidebar on resize to desktop (lg) or Escape key
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024 && isMobileSidebarOpen) {
        setIsMobileSidebarOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMobileSidebarOpen) {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileSidebarOpen]);

  const handleCloseTutorial = async () => {
    setIsTutorialOpen(false);
    const localKey = `tutorial_seen_v3_${username.toLowerCase()}`;
    localStorage.setItem(localKey, 'true');

    // After tutorial completion, if user hasn't seen current version update notes, show them
    const versionSeenKey = `camena_update_seen_v_${APP_VERSION}_${username.toLowerCase()}`;
    const alreadySeenThisVersion = localStorage.getItem(versionSeenKey) === 'true';
    if (!alreadySeenThisVersion) {
      localStorage.setItem(versionSeenKey, 'true');
    }

    // Update in Supabase so login count is saved and has_seen_tutorial is marked true
    try {
      const activeMember = members.find(m => m.username?.toLowerCase() === username.toLowerCase());
      const nextCount = Math.max(1, (activeMember?.login_count || 0) + 1);
      await supabase
        .from('members')
        .update({
          login_count: nextCount,
          has_seen_tutorial: true
        })
        .eq('username', username.toLowerCase());

      // Update local members state
      setMembers(prev => prev.map(m =>
        m.username?.toLowerCase() === username.toLowerCase()
          ? { ...m, login_count: nextCount, has_seen_tutorial: true }
          : m
      ));
    } catch (e) {
      console.warn("Could not sync tutorial completion:", e);
    }
  };

  // Applied on <html> (not just the local shell div) so it also reaches
  // MemberDrawer, which renders its own separate .dashboard-shell via a
  // React portal into document.body.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    try {
      localStorage.setItem('adminThemeMode', themeMode);
    } catch {
      // Storage unavailable (private mode / blocked) – theme still applies for this session.
    }

    // Update cursor colors for dark mode
    const cursorDot = document.getElementById('cursor-dot');
    const cursorRing = document.getElementById('cursor-ring');
    if (cursorDot && cursorRing) {
      if (themeMode === 'dark') {
        cursorDot.style.backgroundColor = '#E0E0E0';
        cursorRing.style.borderColor = 'rgba(224, 224, 224, 0.4)';
      } else {
        cursorDot.style.backgroundColor = '';
        cursorRing.style.borderColor = '';
      }
    }
  }, [themeMode]);

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [activeSection]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(open => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const currentUserObj = useMemo(() => {
    const targetId = (currentMemberId || currentMember?.id || '').toUpperCase().trim();
    const targetUsername = (username || currentMember?.username || '').toLowerCase().trim();
    const targetEmail = (currentMember?.email || '').toLowerCase().trim();
    const cleanTargetName = (currentMember?.name || username || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

    // 1. Potrivire exactă după ID-ul unic de membru (ex: M005)
    let found = targetId ? members.find(m => (m.id || '').toUpperCase().trim() === targetId) : undefined;

    // 2. Potrivire exactă după username (ex: dorneanu.madalina)
    if (!found && targetUsername) {
      found = members.find(m => (m.username || '').toLowerCase().trim() === targetUsername);
    }

    // 3. Potrivire exactă după email
    if (!found && targetEmail) {
      found = members.find(m => (m.email || '').toLowerCase().trim() === targetEmail);
    }

    // 4. Potrivire după nume curățat de diacritice / spații
    if (!found && cleanTargetName) {
      found = members.find(m => {
        const cleanMName = (m.name || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '');
        const cleanMUser = (m.username || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '');
        return cleanMName === cleanTargetName || cleanMUser === cleanTargetName ||
               (cleanMName.length > 3 && cleanTargetName.length > 3 && (cleanMName.includes(cleanTargetName) || cleanTargetName.includes(cleanMName)));
      });
    }

    if (found) return found;

    // Dacă membrul este furnizat din sesiunea AuthContext, îl folosim direct pentru a evita afișarea datoriilor false
    if (currentMember && currentMember.name) {
      return currentMember;
    }

    const isStefan = targetUsername === 'stan.stefan' || targetId === 'M061' || targetId === 'M050';
    const isAdminUser = targetUsername === 'admin' || targetId === 'M058';
    return {
      id: isStefan ? 'M061' : (isAdminUser ? 'ADMIN_SYS' : `M_${username || 'user'}`),
      name: isStefan ? 'STAN STEFAN' : (isAdminUser ? 'ADMINISTRATOR CONDUCERE' : (username?.toUpperCase() || 'MEMBRU')),
      username: username || 'user',
      role: (isStefan || isAdminUser) ? 'admin' : 'member',
      status: 'active',
      hours: 24,
      presences: 12,
      attendanceRate: '100%',
      qualification: 'Maxim',
      totalPaid: 0,
      totalDebt: 0,
    };
  }, [members, username, currentMember, currentMemberId]);

  const isAdmin = currentUserObj?.role?.toLowerCase() === 'admin' || username?.toLowerCase() === 'admin' || username?.toLowerCase() === 'stan.stefan';

  const memberAlerts = useMemberAlerts(currentUserObj, events, isAdmin);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([]);

  useEffect(() => {
    const unsubscribeEvents = subscribeToTable<any>('events', (data) => {
      if (data) {
        setEvents(data);
      }
    });

    return () => {
      unsubscribeEvents();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const data = await fetchMembers();
        if (isMounted) setMembers(data);
      } catch (err) {
        console.error("Initialization failed", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = (delayMs = 400) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (isMounted) loadData();
      }, delayMs);
    };

    // 1. Multiplexed Supabase Realtime channel with 400ms debounce to avoid duplicate payment queries
    const coreSyncChannel = supabase
      .channel('dashboard_core_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, () => scheduleRefresh(400))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => scheduleRefresh(450))
      .subscribe();

    // 2. Mobile wake-up & browser tab focus listeners
    const handleWakeup = () => {
      if (document.visibilityState === 'visible') {
        scheduleRefresh(350);
      }
    };

    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('focus', handleWakeup);

    // 3. Fallback heartbeat poller (every 25s) to guarantee real-time sync on mobile networks
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadData();
      }
    }, 180000); // 3 min (era 25 s): reduce drastic egress; Realtime acoperă actualizările imediate

    return () => {
      isMounted = false;
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(coreSyncChannel);
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
      clearInterval(pollInterval);
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;

    const fetchPitches = async () => {
      const { data } = await supabase.from('project_pitches').select('id');
      if (data) {
        const readPitchIds = JSON.parse(localStorage.getItem('readPitchIds') || '[]');
        const unreadCount = data.filter((p: any) => !readPitchIds.includes(p.id)).length;
        setUnreadPitchesCount(unreadCount);
      }
    };

    fetchPitches();

    const channel = supabase
      .channel('dashboard_pitches_count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_pitches' }, () => {
        fetchPitches();
      })
      .subscribe();

    const handlePitchesRead = () => setUnreadPitchesCount(0);
    window.addEventListener('pitchesReadUpdated', handlePitchesRead);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('pitchesReadUpdated', handlePitchesRead);
    };
  }, [isAdmin]);

  const isTrezorierMaster = Boolean(
    isAdmin ||
    currentUserObj?.boardPosition?.toLowerCase().includes('trezorier') ||
    currentUserObj?.boardPosition?.toLowerCase().includes('presedinte') ||
    currentUserObj?.username?.toLowerCase() === 'stan.stefan' ||
    username?.toLowerCase() === 'admin'
  );

  const handleUpdateMember = (updatedMember: any) => {
    setMembers(prev => {
      const exists = prev.some(m => m.id === updatedMember.id);
      if (exists) {
        return prev.map(m => m.id === updatedMember.id ? updatedMember : m);
      } else {
        return [...prev, updatedMember];
      }
    });
  };

  const handleDeleteMember = (deletedId: string) => {
    setMembers(prev => prev.filter(m => m.id !== deletedId));
  };

  const [experienceMode, setExperienceMode] = useState<'easy' | 'advanced'>(() => {
    if (typeof window === 'undefined') return 'easy';
    try {
      return (localStorage.getItem('ui_experience_mode') as 'easy' | 'advanced') || 'easy';
    } catch {
      return 'easy';
    }
  });

  const MENU_CATEGORIES: { title: string; items: { id: string; label: string; icon: any; count?: number }[] }[] = useMemo(() => {
    if (experienceMode === 'easy') {
      if (isAdmin) {
        return [
          {
            title: "General",
            items: [
              { id: 'dashboard', label: 'Panou principal', icon: Home },
            ]
          },
          {
            title: "Administrare",
            items: [
              { id: 'hub_admin_echipa', label: 'Membri și echipă', icon: Users },
              { id: 'hub_admin_finante', label: 'Finanțe și trezorerie', icon: PieChart },
              { id: 'hub_admin_comunitate', label: 'Decizii și comunitate', icon: Megaphone },
            ]
          },
          {
            title: "Cont",
            items: [
              { id: 'profil', label: 'Profilul meu', icon: User }
            ]
          }
        ];
      }

      // Member in Easy Mode
      return [
        {
          title: "General",
          items: [
            { id: 'dashboard', label: 'Acasă', icon: Home },
          ]
        },
        {
          title: "Activitate",
          items: [
            { id: 'hub_activitate', label: 'Activitate și prezență', icon: CheckCircle },
            { id: 'hub_comunitate', label: 'Comunitate', icon: MessageSquare },
          ]
        },
        {
          title: "Cont",
          items: [
            { id: 'profil', label: 'Profilul meu', icon: User }
          ]
        }
      ];
    }

    // Advanced Mode: Full granular categories
    return [
      {
        title: "General",
        items: [
          { id: 'dashboard', label: 'Panou principal', icon: Home },
          { id: 'repartizare', label: 'Repartizare', icon: Users2 },
          { id: 'prezenta', label: 'Prezență', icon: CheckCircle },
          { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
        ]
      },
      {
        title: "Oameni",
        items: [
          ...(isAdmin ? [{ id: 'membri', label: 'Membri', icon: Users }] : []),
          { id: 'kudos', label: 'Kudos & Aprecieri', icon: Heart },
        ]
      },
      {
        title: "Idei și inițiative",
        items: [
          { id: 'idei', label: 'Sondaje', icon: PieChart },
          { id: 'proiecte', label: 'Idei de proiecte', icon: FileText },
          ...(isAdmin ? [{ id: 'comunitate', label: 'Idei din comunitate', icon: Globe }] : []),
          { id: 'sugestii', label: 'Casetă de sugestii', icon: MessageSquarePlus },
          { id: 'stiri', label: 'Știri', icon: Megaphone },
        ]
      },
      ...(isAdmin ? [{
        title: "Trezorerie",
        items: [
          { id: 'buget', label: 'Buget', icon: PieChart },
          { id: 'rapoarte', label: 'Rapoarte', icon: FileText }
        ]
      }] : []),
      ...(isTrezorierMaster ? [{
        title: "Control",
        items: [
          { id: 'audit', label: 'Audit Master', icon: ShieldAlert }
        ]
      }] : []),
      {
        title: "Cont",
        items: [
          { id: 'profil', label: 'Profilul meu', icon: User }
        ]
      }
    ];
  }, [experienceMode, isAdmin, isTrezorierMaster]);

  const renderActiveView = () => {
    // 1. Direct Easy Mode Hub Routing
    if (activeSection === 'hub_activitate') {
      return (
        <MemberActivityHub
          members={members}
          onUpdateMember={handleUpdateMember}
          isAdmin={isAdmin}
          currentUserId={currentUserObj?.id || ''}
          preselectedEventId={preselectedEventIdForExcuse}
        />
      );
    }
    if (activeSection === 'hub_comunitate') {
      return (
        <MemberCommunityHub
          isAdmin={isAdmin}
          currentUserId={currentUserObj?.id || ''}
          currentUsername={currentUserObj?.username || username || ''}
          members={members}
        />
      );
    }
    if (activeSection === 'hub_admin_echipa') {
      return (
        <AdminTeamHub
          members={members}
          onUpdateMember={handleUpdateMember}
          onMemberDeleted={handleDeleteMember}
          onAddMemberClick={() => setIsMemberModalOpen(true)}
          isAdmin={isAdmin}
          currentUserId={currentUserObj?.id || ''}
          currentUserObj={currentUserObj}
          preselectedEventId={preselectedEventIdForExcuse}
          membersViewSeed={membersViewSeed}
        />
      );
    }
    if (activeSection === 'hub_admin_finante') {
      return (
        <AdminFinanceHub
          isAdmin={isAdmin}
          isTrezorierMaster={isTrezorierMaster}
          currentUserObj={currentUserObj}
          members={members}
          onUpdateMember={handleUpdateMember}
          ViewPaymentsComponent={ViewPayments}
          ViewReportsComponent={ViewReports}
        />
      );
    }
    if (activeSection === 'hub_admin_comunitate') {
      return (
        <AdminCommunityHub
          isAdmin={isAdmin}
          currentUserId={currentUserObj?.id || ''}
          currentUsername={currentUserObj?.username || username || ''}
          members={members}
        />
      );
    }

    // 2. Fallback / Subtab Routing for Easy Mode (Deep Linking from Notifications & Palette)
    if (experienceMode === 'easy') {
      if (isAdmin) {
        if (activeSection === 'membri' || activeSection === 'repartizare' || activeSection === 'prezenta' || activeSection === 'calendar' || activeSection === 'evenimente' || activeSection === 'eveniment' || activeSection === 'events') {
          const mappedTeamTab = (activeSection === 'membri' || activeSection === 'repartizare' || activeSection === 'prezenta') ? activeSection : 'calendar';
          return (
            <AdminTeamHub
              initialSubtab={mappedTeamTab}
              members={members}
              onUpdateMember={handleUpdateMember}
              onMemberDeleted={handleDeleteMember}
              onAddMemberClick={() => setIsMemberModalOpen(true)}
              isAdmin={isAdmin}
              currentUserId={currentUserObj?.id || ''}
              currentUserObj={currentUserObj}
              preselectedEventId={preselectedEventIdForExcuse}
              membersViewSeed={membersViewSeed}
            />
          );
        }
        if (activeSection === 'buget' || activeSection === 'istoric' || activeSection === 'rapoarte' || activeSection === 'audit') {
          return (
            <AdminFinanceHub
              initialSubtab={activeSection}
              isAdmin={isAdmin}
              isTrezorierMaster={isTrezorierMaster}
              currentUserObj={currentUserObj}
              members={members}
              onUpdateMember={handleUpdateMember}
              ViewPaymentsComponent={ViewPayments}
              ViewReportsComponent={ViewReports}
            />
          );
        }
        if (activeSection === 'stiri' || activeSection === 'news' || activeSection === 'idei' || activeSection === 'forum' || activeSection === 'comunitate' || activeSection === 'kudos' || activeSection === 'sugestii' || activeSection === 'proiecte') {
          const mapped = (activeSection === 'news' ? 'stiri' : (activeSection === 'proiecte' || activeSection === 'forum') ? 'sugestii' : activeSection);
          return (
            <AdminCommunityHub
              initialSubtab={mapped}
              isAdmin={isAdmin}
              currentUserId={currentUserObj?.id || ''}
              currentUsername={currentUserObj?.username || username || ''}
              members={members}
            />
          );
        }
      } else {
        // Member Easy Mode Sub-routing
        if (activeSection === 'prezenta' || activeSection === 'calendar' || activeSection === 'evenimente' || activeSection === 'events') {
          const mapped = activeSection === 'prezenta' ? 'prezenta' : 'calendar';
          return (
            <MemberActivityHub
              initialSubtab={mapped}
              members={members}
              onUpdateMember={handleUpdateMember}
              isAdmin={isAdmin}
              currentUserId={currentUserObj?.id || ''}
              currentUserObj={currentUserObj}
              preselectedEventId={preselectedEventIdForExcuse}
            />
          );
        }
        if (activeSection === 'stiri' || activeSection === 'news' || activeSection === 'idei' || activeSection === 'forum' || activeSection === 'kudos' || activeSection === 'sugestii' || activeSection === 'proiecte') {
          const mapped = (activeSection === 'news' ? 'stiri' : (activeSection === 'proiecte' || activeSection === 'forum') ? 'sugestii' : activeSection);
          return (
            <MemberCommunityHub
              initialSubtab={mapped}
              isAdmin={isAdmin}
              currentUserId={currentUserObj?.id || ''}
              currentUsername={currentUserObj?.username || username || ''}
              members={members}
            />
          );
        }
      }
    }

    // 3. Standard Routing (Advanced Mode or Dedicated Views)
    switch (activeSection) {
      case 'dashboard': return (
        <ViewDashboard
          members={members}
          currentUserObj={currentUserObj}
          isAdmin={isAdmin}
          onNavigateToSection={setActiveSection}
          onRedirectToExcuse={(eventId) => {
            setPreselectedEventIdForExcuse(eventId);
            setActiveSection(experienceMode === 'easy' ? (isAdmin ? 'hub_admin_echipa' : 'hub_activitate') : 'prezenta');
          }}
          events={events}
        />
      );
      case 'repartizare': return (
        <RepartizareView
          isAdmin={isAdmin}
          members={members}
          currentUserId={currentUserObj?.id || ''}
        />
      );
      case 'membri': return (
        <MembersView
          members={members}
          onUpdateMember={handleUpdateMember}
          onMemberDeleted={handleDeleteMember}
          onAddMemberClick={() => setIsMemberModalOpen(true)}
          isAdmin={isAdmin}
          initialSearchTerm={membersViewSeed.search}
          initialSelectedMemberId={membersViewSeed.memberId}
          currentUserObj={currentUserObj}
        />
      );
      case 'prezenta': return (
        <AttendanceView
          members={members}
          onUpdateMember={handleUpdateMember}
          isAdmin={isAdmin}
          currentUserId={currentUserObj?.id || ''}
          currentUserObj={currentUserObj}
          preselectedEventId={preselectedEventIdForExcuse}
        />
      );
      case 'kudos': return (
        <KudosView
          currentUserId={currentUserObj?.id || ''}
          currentUsername={currentUserObj?.username || username || ''}
          members={members}
        />
      );
      case 'sugestii': return (
        <SuggestionsView
          currentUserId={currentUserObj?.id || ''}
          currentUsername={currentUserObj?.username || username || ''}
          isAdmin={isAdmin}
          members={members}
        />
      );
      case 'calendar':
      case 'evenimente':
      case 'eveniment':
      case 'events':
        return (
          <EventsView
            isAdmin={isAdmin}
            members={members}
            currentUserId={currentUserObj?.id || ''}
            currentUserObj={currentUserObj}
            onUpdateMember={handleUpdateMember}
            onNavigateToAttendance={(eventId) => {
              setPreselectedEventIdForExcuse(eventId);
              setActiveSection(experienceMode === 'easy' ? (isAdmin ? 'hub_admin_echipa' : 'hub_activitate') : 'prezenta');
            }}
          />
        );
      case 'idei': return <IdeasView isAdmin={isAdmin} currentUserId={currentUserObj?.id || ''} currentUsername={currentUserObj?.username || username || ''} />;
      case 'comunitate': return <CommunityIdeasView isAdmin={isAdmin} currentUserId={currentUserObj?.id || ''} />;
      case 'proiecte':
      case 'forum':
        return <ProjectProposalsView isAdmin={isAdmin} currentUserId={currentUserObj?.id || ''} currentUsername={currentUserObj?.username || username || ''} />;
      case 'stiri':
      case 'news':
        return <NewsView isAdmin={isAdmin} currentUserId={currentUserObj?.id || ''} currentUsername={currentUserObj?.name || currentUserObj?.username || username || ''} />;
      case 'istoric': return <ViewPayments members={members} onUpdateMember={handleUpdateMember} isAdmin={isAdmin} />;
      case 'buget': return (
        <BudgetView
          isAdmin={isAdmin}
          currentUserObj={currentUserObj}
          members={members}
        />
      );
      case 'rapoarte': return <ViewReports members={members} />;
      case 'audit': return (
        <MasterAuditView
          currentUserObj={currentUserObj}
          isAdmin={isAdmin}
          members={members}
        />
      );
      case 'profil': return (
        <ViewProfile
          currentUserObj={currentUserObj}
          onUpdateMember={handleUpdateMember}
          members={members}
        />
      );
      default: return (
        <ViewDashboard
          members={members}
          currentUserObj={currentUserObj}
          isAdmin={isAdmin}
          onNavigateToSection={setActiveSection}
          onRedirectToExcuse={(eventId) => {
            setPreselectedEventIdForExcuse(eventId);
            setActiveSection(experienceMode === 'easy' ? (isAdmin ? 'hub_admin_echipa' : 'hub_activitate') : 'prezenta');
          }}
          events={events}
        />
      );
    }
  };

  const activeTitle = MENU_CATEGORIES.flatMap(c => c.items).find(i => i.id === activeSection)?.label || 'Dashboard';

  if (loading) {
    return (
      <div className="dashboard-shell min-h-screen flex items-center justify-center" style={{ background: 'var(--paper)' }}>
        <div role="status" aria-label="Se încarcă" className="w-10 h-10 border-4 border-[color:var(--rotary-blue)] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const commandPaletteNavItems: CommandNavItem[] = [
    ...MENU_CATEGORIES.flatMap(cat =>
      cat.items.map(item => ({ ...item, category: cat.title }))
    ),
  ];

  return (
    <div
      className="dashboard-shell h-screen h-dvh font-[family-name:var(--font-ui)] text-[color:var(--ink)] flex relative overflow-hidden"
      style={{
        '--theme-color': 'var(--rotary-blue)',
        background: 'var(--paper)',
        transition: 'background 0.2s ease'
      } as React.CSSProperties}
    >
      {/* Skip link: first focusable element. Uses preventDefault + programmatic focus
          so the URL hash (used for app routing in main.tsx) is never changed. */}
      <a
        href="#dashboard-main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('dashboard-main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-[4px] focus:bg-[var(--ink)] focus:text-[color:var(--paper)] focus:text-sm focus:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[color:var(--rotary-blue)]"
      >
        Sari la conținut
      </a>

      {/* Mobile Sidebar Overlay (Closes sidebar on tap outside) */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-[rgba(16,29,52,0.55)] z-40 lg:hidden cursor-pointer"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        id="adm-sidebar-nav"
        className={`adm-sidebar fixed h-screen h-dvh top-0 left-0 flex flex-col z-50 overflow-hidden bg-[var(--paper-card)] border-r border-[var(--line)] transition-[width,transform] duration-200 motion-reduce:transition-none lg:translate-x-0 ${
          isSidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        } w-72 max-w-[85vw] ${
          isMobileSidebarOpen ? 'translate-x-0 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)]' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 pt-[max(1.5rem,env(safe-area-inset-top,1.5rem))] pb-4 flex flex-col items-center relative border-b border-[var(--line)] shrink-0">
          {/* Close button for mobile sidebar */}
          <button
            onClick={() => setIsMobileSidebarOpen(false)}
            className="lg:hidden absolute top-[max(1rem,env(safe-area-inset-top,1rem))] right-4 min-w-10 min-h-10 inline-flex items-center justify-center p-2.5 text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[var(--line)] rounded-[4px] transition-colors duration-150 cursor-pointer focus-ring"
            type="button"
            title="Închide"
            aria-label="Închide meniul"
          >
            <X size={18} aria-hidden="true" />
          </button>
          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(v => !v)}
            className="hidden lg:flex absolute top-4 right-3 p-1.5 text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[var(--line)] rounded-[4px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
            title={isSidebarCollapsed ? 'Expandează' : 'Restrânge'}
            aria-label="Meniu lateral extins"
            aria-expanded={!isSidebarCollapsed}
            aria-controls="adm-sidebar-nav"
          >
            {isSidebarCollapsed ? <ChevronsRight size={15} aria-hidden="true" /> : <ChevronsLeft size={15} aria-hidden="true" />}
          </button>

          <img
            src="/logo.png"
            alt="Interact Camena Logo"
            className={`w-auto object-contain mb-3 transition-[height] duration-200 ${isSidebarCollapsed ? 'h-9' : 'h-14'}`}
          />
          {!isSidebarCollapsed && (
            <div className="text-xs text-center text-[color:var(--ink-soft)]">
              District 2241 · Piatra-Neamț
            </div>
          )}
        </div>

        <nav aria-label="Navigație principală" className="adm-sidebar-scroll p-3 space-y-5 flex-1 overflow-y-auto">
          {MENU_CATEGORIES.map((category, idx) => (
            <div key={idx}>
              {!isSidebarCollapsed && (
                <h3 className="px-4 mb-1 text-xs font-medium text-[color:var(--ink-soft)]">
                  {category.title}
                </h3>
              )}
              <div className="space-y-1">
                {category.items.map(item => {
                  const isActive = activeSection === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => {
                        setActiveSection(item.id);
                        setIsMobileSidebarOpen(false);
                      }}
                      title={isSidebarCollapsed ? item.label : undefined}
                      aria-label={isSidebarCollapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`adm-nav-item w-full min-h-10 flex items-center gap-3 py-2.5 transition-colors duration-150 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--rotary-blue)] ${
                        isSidebarCollapsed ? 'justify-center px-0' : 'px-4'
                      } ${isActive
                        ? 'active text-[color:var(--ink)] bg-[var(--line)] font-semibold'
                        : 'text-[color:var(--ink-soft)] font-medium hover:text-[color:var(--ink)] hover:bg-[var(--line)]'
                      }`}
                    >
                      <Icon
                        size={17}
                        className={`shrink-0 transition-colors duration-150 ${isActive ? 'text-[color:var(--rotary-blue)]' : ''}`}
                        aria-hidden="true"
                      />
                      {!isSidebarCollapsed && <span className="text-sm flex-1 text-left">{item.label}</span>}
                      {!isSidebarCollapsed && item.id === 'comunitate' && unreadPitchesCount > 0 && (
                        <span
                          className="text-xs font-semibold tabular-nums text-[color:var(--rotary-blue)]"
                          role="img"
                          aria-label={`${unreadPitchesCount} ${unreadPitchesCount === 1 ? 'idee necitită' : 'idei necitite'}`}
                        >
                          +{unreadPitchesCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0.75rem))] border-t border-[var(--line)] shrink-0">
          <button
            type="button"
            onClick={onLogout}
            title={isSidebarCollapsed ? 'Deconectare' : undefined}
            aria-label={isSidebarCollapsed ? 'Deconectare' : undefined}
            className={`w-full min-h-10 flex items-center gap-3 py-2.5 rounded-[4px] text-[color:var(--bad)] hover:bg-[var(--line)] font-medium transition-colors duration-150 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--bad)] ${isSidebarCollapsed ? 'justify-center px-0' : 'px-4'}`}
          >
            <LogOut size={17} className="shrink-0" aria-hidden="true" />
            {!isSidebarCollapsed && <span className="text-sm">Deconectare</span>}
          </button>
        </div>
      </aside>

      <main
        id="dashboard-main"
        tabIndex={-1}
        className={`flex-1 flex flex-col h-screen h-dvh overflow-y-auto relative transition-[margin] duration-200 motion-reduce:transition-none focus:outline-none ${isSidebarCollapsed ? 'lg:ml-20' : 'lg:ml-64'}`}
      >

        {/* Header */}
        <header className="adm-header sticky top-0 z-30 px-3 sm:px-6 pb-3 pt-[max(0.875rem,env(safe-area-inset-top,0.875rem))] sm:py-4 flex items-center justify-between bg-[var(--paper)] border-b border-[var(--line)]">
          <div className="flex-1 flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile Sidebar Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden min-h-[42px] min-w-[42px] p-2 -ml-1 text-[color:var(--ink)] hover:bg-[var(--line)] rounded-[4px] transition-colors duration-150 shrink-0 touch-manipulation border border-[var(--line)] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
              title="Meniu"
              aria-label="Deschide meniul"
              aria-expanded={isMobileSidebarOpen}
              aria-controls="adm-sidebar-nav"
            >
              <Menu size={22} aria-hidden="true" />
            </button>

            <h1 className="text-lg sm:text-xl md:text-2xl font-[family-name:var(--font-display)] font-semibold text-[color:var(--ink)] truncate">
              {activeTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 md:gap-4 shrink-0">
            <ClockWidget events={events} />

            {/* Easy / Advanced Mode Toggle Switch */}
            <div className="hidden sm:flex items-center p-0.5 rounded-[4px] border border-[var(--line)] bg-[var(--paper-card)]" role="group" aria-label="Mod interfață">
              <button
                type="button"
                aria-pressed={experienceMode === 'easy'}
                onClick={() => {
                  setExperienceMode('easy');
                  try {
                    localStorage.setItem('ui_experience_mode', 'easy');
                  } catch {
                    // Storage unavailable – mode still applies for this session.
                  }
                  toast.success('Mod simplu activat');
                }}
                className={`flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-[3px] text-xs font-semibold transition-colors duration-150 cursor-pointer focus-ring ${
                  experienceMode === 'easy'
                    ? 'bg-[var(--ink)] text-[color:var(--paper)]'
                    : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
                title="Mod simplu: secțiunile sunt grupate în câteva pagini"
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>Simplu</span>
              </button>
              <button
                type="button"
                aria-pressed={experienceMode === 'advanced'}
                onClick={() => {
                  setExperienceMode('advanced');
                  try {
                    localStorage.setItem('ui_experience_mode', 'advanced');
                  } catch {
                    // Storage unavailable – mode still applies for this session.
                  }
                  toast.success('Mod avansat activat');
                }}
                className={`flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-[3px] text-xs font-semibold transition-colors duration-150 cursor-pointer focus-ring ${
                  experienceMode === 'advanced'
                    ? 'bg-[var(--ink)] text-[color:var(--paper)]'
                    : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                }`}
                title="Mod avansat: fiecare secțiune are pagina ei"
              >
                <Zap size={13} aria-hidden="true" />
                <span>Avansat</span>
              </button>
            </div>

            {/* Smart Notifications Bell Dropdown */}
            <NotificationsDropdown
              currentUserId={currentUserObj?.id}
              currentUsername={currentUserObj?.username || username}
              isAdmin={isAdmin}
              onNavigateToSection={setActiveSection}
            />

            {/* Light / Dark toggle */}
            <button
              type="button"
              onClick={() => setThemeMode(m => m === 'dark' ? 'light' : 'dark')}
              className="p-2 sm:p-2.5 rounded-[4px] border border-[var(--line)] bg-[var(--paper-card)] hover:bg-[var(--line)] text-[color:var(--ink)] transition-colors duration-150 shrink-0 cursor-pointer min-h-10 min-w-10 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--rotary-blue)]"
              title={themeMode === 'dark' ? 'Comută la mod luminos' : 'Comută la mod întunecat'}
              aria-label="Mod întunecat"
              aria-pressed={themeMode === 'dark'}
            >
              {themeMode === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>

            {/* Search / command palette trigger */}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              aria-label="Caută"
              className="hidden md:flex items-center justify-center xl:justify-start gap-2 min-h-10 min-w-10 px-2.5 xl:pl-3.5 xl:pr-2.5 py-2 bg-[var(--paper-card)] hover:border-[color:var(--ink-soft)] border border-[var(--line)] rounded-[4px] text-sm text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] transition-colors duration-150 xl:w-48 cursor-pointer focus-ring"
            >
              <Search size={15} className="shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline flex-1 text-left truncate">Caută…</span>
              <kbd className="hidden xl:inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded-[3px] border border-[var(--line)] text-[color:var(--ink-soft)]">⌘K</kbd>
            </button>

            {/* User menu */}
            <div className="relative">
              {(() => {
                const hour = new Date().getHours();
                const greeting = (hour >= 5 && hour < 12)
                  ? 'Bună dimineața'
                  : (hour >= 12 && hour < 18)
                    ? 'Bună ziua'
                    : 'Bună seara';
                const userNickname = currentUserObj?.nickname?.trim() || currentUserObj?.name?.trim().split(' ')[0] || username;
                const avatarInitial = (userNickname || 'U').charAt(0).toUpperCase();

                return (
                  <>
                    <button
                      type="button"
                      aria-expanded={isUserMenuOpen}
                      aria-label={`Meniu cont: ${userNickname}`}
                      onClick={() => setIsUserMenuOpen(v => !v)}
                      className="flex items-center gap-1.5 sm:gap-2.5 bg-[var(--paper-card)] hover:bg-[var(--line)] pl-1.5 sm:pl-2.5 pr-2 sm:pr-3 py-1.5 rounded-[4px] border border-[var(--line)] transition-colors duration-150 cursor-pointer text-[color:var(--ink)] min-h-10 focus-ring"
                    >
                      {(currentUserObj?.avatar || currentUserObj?.photo_url || currentUserObj?.photoUrl) ? (
                        <img
                          src={currentUserObj.avatar || currentUserObj.photo_url || currentUserObj.photoUrl}
                          alt=""
                          className="w-7 h-7 rounded-full object-cover border border-[var(--line)] shrink-0"
                        />
                      ) : (
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center font-semibold text-sm shrink-0 bg-[var(--ink)] text-[color:var(--paper)]"
                          aria-hidden="true"
                        >
                          {avatarInitial}
                        </div>
                      )}
                      <div className="hidden xl:flex flex-col leading-tight text-left">
                        <span className="text-[11px] text-[color:var(--ink-soft)] -mb-0.5">
                          {greeting}
                        </span>
                        <span className="text-sm font-semibold text-[color:var(--ink)]">
                          {userNickname}
                        </span>
                      </div>
                      <ChevronDown size={14} aria-hidden="true" className={`text-[color:var(--ink-soft)] transition-transform duration-150 ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                    </button>

                    <AnimatePresence>
                      {isUserMenuOpen && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.15 }}
                            className="absolute right-0 top-[calc(100%+0.5rem)] w-60 z-50 p-1.5 rounded-[6px] bg-[var(--paper-card)] text-[color:var(--ink)] border border-[var(--line)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)]"
                          >
                            <div className="px-3.5 py-2.5 border-b border-[var(--line)] mb-1">
                              <div className="text-sm font-semibold text-[color:var(--ink)] truncate">
                                {currentUserObj?.name || userNickname}
                              </div>
                              <div className="text-xs text-[color:var(--ink-soft)] mt-0.5">
                                {currentUserObj?.role === 'admin' ? (currentUserObj.boardPosition || 'Consiliul director') : 'Voluntar'}
                              </div>
                            </div>

                            {/* Easy / Advanced Mode Toggle in Dropdown */}
                            <button
                              onClick={() => {
                                const next = experienceMode === 'easy' ? 'advanced' : 'easy';
                                setExperienceMode(next);
                                try {
                                  localStorage.setItem('ui_experience_mode', next);
                                } catch {
                                  // Storage unavailable – mode still applies for this session.
                                }
                                setIsUserMenuOpen(false);
                                toast.success(next === 'easy' ? 'Mod simplu activat' : 'Mod avansat activat');
                              }}
                              className="w-full min-h-10 flex items-center justify-between px-3.5 py-2.5 rounded-[4px] text-sm text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[var(--line)] text-left transition-colors duration-150 cursor-pointer focus-ring"
                            >
                              <div className="flex items-center gap-2">
                                {experienceMode === 'easy' ? <Zap size={14} aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
                                <span>{experienceMode === 'easy' ? 'Treci la modul avansat' : 'Treci la modul simplu'}</span>
                              </div>
                              <span className="text-xs text-[color:var(--ink-soft)]">
                                {experienceMode === 'easy' ? 'acum: simplu' : 'acum: avansat'}
                              </span>
                            </button>

                            <button
                              onClick={() => { setActiveSection('profil'); setIsUserMenuOpen(false); }}
                              className="w-full min-h-10 flex items-center gap-2.5 px-3.5 py-2.5 rounded-[4px] text-sm text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[var(--line)] text-left transition-colors duration-150 cursor-pointer focus-ring"
                            >
                              <Settings size={15} aria-hidden="true" /> Profilul meu
                            </button>
                            <button
                              onClick={() => { setIsTutorialOpen(true); setIsUserMenuOpen(false); }}
                              className="w-full min-h-10 flex items-center gap-2.5 px-3.5 py-2.5 rounded-[4px] text-sm text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[var(--line)] text-left transition-colors duration-150 cursor-pointer focus-ring"
                            >
                              <Compass size={15} aria-hidden="true" /> Reia turul ghidat
                            </button>
                            <button
                              onClick={onLogout}
                              className="w-full min-h-10 flex items-center gap-2.5 px-3.5 py-2.5 rounded-[4px] text-sm text-[color:var(--bad)] hover:bg-[var(--line)] text-left transition-colors duration-150 cursor-pointer focus-ring"
                            >
                              <LogOut size={15} aria-hidden="true" /> Deconectare
                            </button>
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </>
                );
              })()}
            </div>
          </div>
        </header>

        <MemberAlertsBar alerts={memberAlerts} dismissedIds={dismissedAlertIds} onDismiss={(id) => setDismissedAlertIds(prev => [...prev, id])} />

        {/* Dynamic View Content */}
        <div className="p-3.5 sm:p-5 md:p-8 w-full max-w-full relative z-10 pb-20">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: easeOut }}
            >
              <Suspense fallback={<ViewLoadingSkeleton />}>
                {renderActiveView()}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Command Palette (Ctrl/Cmd+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        navItems={commandPaletteNavItems}
        members={members}
        onNavigate={(sectionId) => {
          if (sectionId === '__update_log') {
            handleOpenUpdateLog('all');
            return;
          }
          setMembersViewSeed({});
          setActiveSection(sectionId);
        }}
        onSelectMember={(member) => { setMembersViewSeed({ memberId: member.id, search: member.name }); setActiveSection('membri'); }}
      />

      {/* Add Member Modal - Conditional on-demand load */}
      {isMemberModalOpen && (
        <Suspense fallback={null}>
          <AddMemberModal
            isOpen={isMemberModalOpen}
            onClose={() => setIsMemberModalOpen(false)}
            members={members}
            currentUserObj={currentUserObj}
            onAddMember={(newMember) => {
              setMembers(prev => [...prev, newMember]);
            }}
          />
        </Suspense>
      )}

      {/* Platform Tutorial Modal - Conditional on-demand load */}
      {isTutorialOpen && (
        <Suspense fallback={null}>
          <PlatformTutorialModal
            isOpen={isTutorialOpen}
            onClose={handleCloseTutorial}
            isMandatoryFirstTime={Boolean(currentUserObj && (currentUserObj.login_count === 0 || !currentUserObj.has_seen_tutorial))}
            currentUser={currentUserObj}
          />
        </Suspense>
      )}

      {/* Platform Update Log Modal */}
      {isUpdateModalOpen && (
        <Suspense fallback={null}>
          <UpdateLogModal
            isOpen={isUpdateModalOpen}
            onClose={handleCloseUpdateModal}
            currentUser={currentUserObj}
            initialTab={updateModalInitialTab}
          />
        </Suspense>
      )}
    </div>
  );
}
