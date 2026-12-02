import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { 
  CheckCircle2, Clock, ChevronDown, Lock, Loader2, MessageSquare, 
  Search, RotateCcw, Check, X, Archive, UserCheck, UserX, AlertCircle, 
  Award, Info, Unlock, Calendar 
} from 'lucide-react';
import { 
  EventData, AbsenceRequest, fetchAbsenceRequests, saveAbsenceRequest, 
  deleteAbsenceRequest, recordAttendance, fetchEvents, saveEvent, 
  updateMemberFields, isSystemAccount, logScoreAudit 
} from '../../../utils/supabaseService';
import { toast } from '../../ui/Toast';
import { triggerAbsencePushNotification, triggerAdminAbsenceRequestNotification } from '../../../utils/pushNotifications';
import { Badge } from '../../ui/Badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import { getRomaniaDateTimeMs } from '../../../utils/romaniaTime';
import { normalizeDiacritics } from '../../../utils/text';
import { calculateQualification } from '../../../utils/finance';
import { fallbackAvatar } from '../../../utils/avatar';

interface AttendanceViewProps {
  members: any[];
  onUpdateMember: (updatedMember: any) => void;
  isAdmin: boolean;
  currentUserId?: string;
  currentUserObj?: any;
  preselectedEventId?: string;
}

const MemberAttendanceView = ({ member, events, currentUserId, preselectedEventId }: { member: any, events: EventData[], currentUserId: string, preselectedEventId?: string }) => {
  const [requests, setRequests] = useState<AbsenceRequest[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(preselectedEventId || '');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (preselectedEventId) {
      setSelectedEventId(preselectedEventId);
    }
  }, [preselectedEventId]);

  useEffect(() => {
    if (member?.role === 'admin' || !currentUserId) {
      setLoading(false);
      return;
    }
    async function load() {
      try {
        const allReqs = await fetchAbsenceRequests();
        setRequests(allReqs.filter(r => r.memberId === currentUserId).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
      } catch (e) {
        toast.error('Eroare la încărcarea cererilor.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [currentUserId, member?.role]);

  if (member?.role === 'admin') {
    return (
      <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-5 sm:p-6 shadow-xs space-y-6 font-[family-name:var(--font-ui)]">
        <h2 className="text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Situație Prezențe</h2>
        <div className="p-4 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-[color:var(--warn)] shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--warn)] font-bold text-xs font-[family-name:var(--font-ui)]">Board / Admin</span>
            <span className="font-bold text-xs sm:text-sm font-[family-name:var(--font-ui)]">Statut exonerat de la evidența orelor și prezențelor de voluntariat.</span>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !reason.trim()) return;

    try {
      const newReq: AbsenceRequest = {
        id: `req_${Date.now()}`,
        eventId: selectedEventId,
        memberId: currentUserId,
        memberName: member?.name || 'Membru',
        reason,
        status: 'pending',
        timestamp: new Date().toISOString()
      };
      await saveAbsenceRequest(newReq);
      triggerAdminAbsenceRequestNotification(member?.name || 'Membru', reason.trim());
      setRequests(prev => [newReq, ...prev]);
      setSelectedEventId('');
      setReason('');
      toast.success('Cererea a fost trimisă.');
    } catch (err) {
      toast.error('Eroare la trimiterea cererii.');
    }
  };

  const handleCancelPendingRequest = async (reqId: string) => {
    try {
      await deleteAbsenceRequest(reqId);
      setRequests(prev => prev.filter(r => r.id !== reqId));
      toast.success('Cererea ta de învoire a fost anulată.');
    } catch (e) {
      toast.error('Eroare la anularea cererii.');
    }
  };

  const eligibleEvents = events.filter(ev => !ev.attendanceClosed).filter(ev => {
    const rsvp = ev.rsvps?.[currentUserId] || 'none';
    return rsvp !== 'present' && rsvp !== 'excused';
  });

  return (
    <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-5 sm:p-6 shadow-xs font-[family-name:var(--font-ui)]">
      <h2 className="text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-6">Situație Prezențe</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="p-4 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)]">
          <div className="text-xs text-[color:var(--ink-soft)] font-bold mb-1 font-[family-name:var(--font-ui)]">Prezențe</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--rotary-blue)]">{member?.presences || 0}</div>
        </div>
        <div className="p-4 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)]">
          <div className="text-xs text-[color:var(--ink-soft)] font-bold mb-1 font-[family-name:var(--font-ui)]">Învoiri</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--ok)]">{member?.excusedAbsences || 0}</div>
        </div>
        <div className="p-4 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)]">
          <div className="text-xs text-[color:var(--ink-soft)] font-bold mb-1 font-[family-name:var(--font-ui)]">Absențe Nemotivate</div>
          <div className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--bad)]">{member?.unexcusedAbsences || 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div>
          <h3 className="text-base font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-4">Trimite Cerere de Învoire</h3>
          <form onSubmit={handleSubmitRequest} className="space-y-4 font-[family-name:var(--font-ui)]">
            <div>
              <label className="block text-xs font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Alege Evenimentul</label>
              <select 
                value={selectedEventId}
                onChange={e => setSelectedEventId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] text-xs font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] cursor-pointer"
                required
              >
                <option value="">-- Selectează Eveniment Activ --</option>
                {eligibleEvents.map(ev => (
                  <option key={ev.id} value={ev.id}>{ev.title} ({new Date(ev.date).toLocaleDateString('ro-RO')})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[color:var(--ink)] mb-1 font-[family-name:var(--font-ui)]">Motivul Absenței</label>
              <textarea 
                value={reason}
                onChange={e => setReason(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] text-xs font-semibold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] h-24 resize-none font-[family-name:var(--font-ui)]"
                placeholder="Ex: Sunt plecat din localitate pentru un concurs școlar..."
                required
              />
            </div>
            <button type="submit" className="w-full py-2.5 btn-civic-primary text-xs font-[family-name:var(--font-ui)] cursor-pointer">
              Trimite Cererea Oficială
            </button>
          </form>
        </div>

        <div>
          <h3 className="text-base font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-4">Istoric Cereri</h3>
          {loading ? (
            <p className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Se încarcă...</p>
          ) : requests.length === 0 ? (
            <p className="text-xs text-[color:var(--ink-soft)] italic font-[family-name:var(--font-ui)]">Nu ai trimis nicio cerere.</p>
          ) : (
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
              {requests.map(req => {
                const ev = events.find(e => e.id === req.eventId);
                return (
                  <div key={req.id} className="p-4 border border-[color:var(--line)] bg-[color:var(--paper-card)] rounded-[6px] font-[family-name:var(--font-ui)]">
                    <div className="flex justify-between items-start mb-2">
                      <div className="font-bold text-xs text-[color:var(--ink)] font-[family-name:var(--font-ui)]">{ev?.title || 'Eveniment Necunoscut'}</div>
                      <Badge 
                        variant={req.status === 'approved' ? 'success' : req.status === 'rejected' ? 'danger' : 'warning'}
                      >
                        {req.status === 'approved' ? 'Aprobat' : req.status === 'rejected' ? 'Respins' : 'În Așteptare'}
                      </Badge>
                    </div>
                    <p className="text-xs text-[color:var(--ink-soft)] bg-[color:var(--paper)] p-2.5 rounded-[4px] font-[family-name:var(--font-ui)]">{req.reason}</p>
                    {req.status === 'rejected' && req.rejectReason && (
                      <div className="mt-2.5 p-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px]">
                        <p className="text-[11px] font-bold text-[color:var(--bad)] mb-0.5 font-[family-name:var(--font-ui)]">Motiv Respingere:</p>
                        <p className="text-xs text-[color:var(--bad)] italic font-[family-name:var(--font-ui)]">{req.rejectReason}</p>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-[11px] text-[color:var(--ink-soft)] mt-2 font-[family-name:var(--font-ui)] tabular-nums">
                      <span>Trimis: {new Date(req.timestamp).toLocaleDateString('ro-RO')}</span>
                      {req.reviewedBy && (
                        <span className="text-[color:var(--ink-soft)] font-semibold font-[family-name:var(--font-ui)]">
                          {req.status === 'approved' ? 'Aprobat de: ' : 'Gestionat de: '}
                          <strong className="text-[color:var(--ink)]">{req.reviewedBy}</strong>
                        </span>
                      )}
                      {req.status === 'pending' && (
                        <button
                          onClick={() => handleCancelPendingRequest(req.id)}
                          className="text-[color:var(--bad)] hover:underline font-bold flex items-center gap-1 cursor-pointer font-[family-name:var(--font-ui)]"
                        >
                          <RotateCcw size={12} /> Anulează Cererea
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export function AttendanceView({ members, onUpdateMember, isAdmin, currentUserId, currentUserObj, preselectedEventId }: AttendanceViewProps) {
  const [events, setEvents] = useState<EventData[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [viewMode, setViewMode] = useState<'active' | 'archive'>('active');
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'present' | 'excused' | 'absent'>('all');
  const [archiveSearch, setArchiveSearch] = useState('');

  const [activeTab, setActiveTab] = useState<'attendance' | 'requests'>('attendance');
  const [requests, setRequests] = useState<AbsenceRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  const [rejectingReq, setRejectingReq] = useState<AbsenceRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [eventDurationInput, setEventDurationInput] = useState('2');
  const [isFinalizing, setIsFinalizing] = useState(false);

  const [showWhatsappModal, setShowWhatsappModal] = useState(false);
  const [whatsappSearchTerm, setWhatsappSearchTerm] = useState('');
  const [isExcusingWhatsapp, setIsExcusingWhatsapp] = useState(false);

  // Filters for smart, rational volunteer roster management
  const [sessionTypeFilter, setSessionTypeFilter] = useState<'all' | 'meeting' | 'project'>('all');
  const [selectedCommitteeFilter, setSelectedCommitteeFilter] = useState<string>('all');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'present' | 'excused' | 'unexcused' | 'none'>('all');
  const [volunteerSearch, setVolunteerSearch] = useState('');

  useBodyScrollLock(showWhatsappModal || showFinalizeModal || !!rejectingReq);

  // Universal session filtering (both meetings AND projects/actions)
  const activeSessions = useMemo(() => {
    return events.filter(e => !e.attendanceClosed);
  }, [events]);

  const archivedSessions = useMemo(() => {
    return events.filter(e => e.attendanceClosed);
  }, [events]);

  const activeMeetings = useMemo(() => {
    return events.filter(e => e.type === 'meeting' && !e.attendanceClosed);
  }, [events]);

  const archivedMeetings = useMemo(() => {
    return events.filter(e => e.type === 'meeting' && e.attendanceClosed);
  }, [events]);

  // Filtered session list by type (All / Meetings / Projects)
  const displayedSessions = useMemo(() => {
    const list = viewMode === 'active' ? activeSessions : archivedSessions;
    if (sessionTypeFilter === 'all') return list;
    return list.filter(e => e.type === sessionTypeFilter);
  }, [viewMode, activeSessions, archivedSessions, sessionTypeFilter]);

  // Load events
  useEffect(() => {
    async function load() {
      try {
        const evs = await fetchEvents();
        evs.sort((a, b) => getRomaniaDateTimeMs(b.date, b.time) - getRomaniaDateTimeMs(a.date, a.time));
        setEvents(evs);
      } catch (err) {
        toast.error('Eroare la încărcarea evenimentelor.');
      } finally {
        setLoadingEvents(false);
      }
    }
    load();
  }, []);

  // Preselected event handling & smart initial selection
  useEffect(() => {
    if (preselectedEventId && events.length > 0) {
      const match = events.find(e => e.id === preselectedEventId);
      if (match) {
        setSelectedEvent(match);
        if (match.attendanceClosed) {
          setViewMode('archive');
        } else {
          setViewMode('active');
        }
        return;
      }
    }

    if (!selectedEvent && events.length > 0) {
      if (activeSessions.length > 0) {
        setSelectedEvent(activeSessions[0]);
        setViewMode('active');
      } else if (archivedSessions.length > 0) {
        setSelectedEvent(archivedSessions[0]);
        setViewMode('archive');
      }
    }
  }, [preselectedEventId, events, activeSessions, archivedSessions]);

  // Switch between Active and Archive modes
  const handleSwitchViewMode = (mode: 'active' | 'archive') => {
    setViewMode(mode);
    if (mode === 'active') {
      if (!selectedEvent || selectedEvent.attendanceClosed) {
        setSelectedEvent(activeSessions[0] || null);
      }
      setActiveTab('attendance');
    } else {
      if (!selectedEvent || !selectedEvent.attendanceClosed) {
        setSelectedEvent(archivedSessions[0] || null);
      }
    }
  };

  // Load requests when an event is selected
  useEffect(() => {
    if (!selectedEvent) return;
    loadRequests(selectedEvent.id);
  }, [selectedEvent?.id]);

  const loadRequests = async (eventId: string) => {
    setLoadingRequests(true);
    try {
      const data = await fetchAbsenceRequests(eventId);
      setRequests(data);
    } catch (err) {
      toast.error('Eroare la încărcarea cererilor de învoire.');
    } finally {
      setLoadingRequests(false);
    }
  };

  const handleQuickWhatsappExcuse = async (memberId: string) => {
    if (!selectedEvent) {
      toast.error('Selectează mai întâi un eveniment.');
      return;
    }
    if (selectedEvent.attendanceClosed) {
      toast.error('Sesiunea de prezență este închisă.');
      return;
    }

    const member = members.find(m => m.id === memberId);
    if (!member) return;

    const adminActorName = currentUserObj?.name || currentUserObj?.nickname || (currentUserObj?.username ? `@${currentUserObj.username}` : (isAdmin ? 'Board / Conducere' : 'Sistem'));
    const adminActorId = currentUserObj?.id;
    const adminActorUsername = currentUserObj?.username;

    setIsExcusingWhatsapp(true);
    try {
      const whatsappReq: AbsenceRequest = {
        id: `req_wa_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        eventId: selectedEvent.id,
        memberId: member.id,
        memberName: member.name,
        reason: `Confirmat pe WhatsApp (Motivat de ${adminActorName})`,
        status: 'approved',
        timestamp: new Date().toISOString(),
        reviewedBy: adminActorName,
        reviewedById: adminActorId,
        reviewedByUsername: adminActorUsername,
        reviewedAt: new Date().toISOString()
      };
      await saveAbsenceRequest(whatsappReq);
      setRequests(prev => [whatsappReq, ...prev]);

      const currentPresence = selectedEvent.rsvps?.[member.id] || 'none';
      let newPresences = member.presences || 0;
      let newExcused = member.excusedAbsences || 0;
      let newUnexcused = member.unexcusedAbsences || 0;

      if (currentPresence === 'present') newPresences = Math.max(0, newPresences - 1);
      if (currentPresence === 'excused') newExcused = Math.max(0, newExcused - 1);
      if (currentPresence === 'unexcused' || currentPresence === 'absent') newUnexcused = Math.max(0, newUnexcused - 1);
      newExcused += 1;

      const qual = calculateQualification(newPresences, newExcused, newUnexcused, member.status, member.role);
      const updatedStats = { 
        presences: newPresences, 
        excusedAbsences: newExcused, 
        unexcusedAbsences: newUnexcused,
        attendanceRate: qual.rate,
        qualification: qual.qualification
      };
      const deltas = {
        presencesDelta: newPresences - (member.presences || 0),
        excusedDelta: newExcused - (member.excusedAbsences || 0),
        unexcusedDelta: newUnexcused - (member.unexcusedAbsences || 0),
      };
      await recordAttendance(selectedEvent.id, member.id, 'excused', deltas);
      await updateMemberFields(member.id, { attendanceRate: qual.rate, qualification: qual.qualification });

      await logScoreAudit({
        id: `audit_${whatsappReq.id}`,
        adminId: adminActorId,
        adminName: adminActorName,
        adminUsername: adminActorUsername,
        targetMemberId: member.id,
        targetMemberName: member.name,
        action: 'ABSENCE_APPROVED',
        reason: `Motivare WhatsApp acordată de ${adminActorName} pentru "${selectedEvent.title}"`
      });

      const updatedEvent = { ...selectedEvent, rsvps: { ...selectedEvent.rsvps, [member.id]: 'excused' } };
      setSelectedEvent(updatedEvent);
      setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
      onUpdateMember({ ...member, ...updatedStats });

      triggerAbsencePushNotification('approved', member.id, `Motivat direct via WhatsApp de către ${adminActorName}`);
      toast.success(`Absența lui ${member.name} a fost motivată prin WhatsApp de ${adminActorName}.`);
    } catch (err) {
      console.error(err);
      toast.error('Eroare la motivarea prin WhatsApp.');
    } finally {
      setIsExcusingWhatsapp(false);
    }
  };

  const handleOpenFinalizeModal = () => {
    if (!selectedEvent) return;

    if (selectedEvent.attendanceClosed) {
      handleReopenAttendance();
      return;
    }

    const defaultHours = selectedEvent.durationHours && selectedEvent.durationHours > 0
      ? String(selectedEvent.durationHours)
      : '2';
    setEventDurationInput(defaultHours);
    setShowFinalizeModal(true);
  };

  const handleReopenAttendance = async () => {
    if (!selectedEvent) return;
    const updatedEvent = { ...selectedEvent, attendanceClosed: false };
    try {
      await saveEvent(updatedEvent);
      setSelectedEvent(updatedEvent);
      setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
      setViewMode('active');
      toast.success('Prezența a fost redeschisă și mutată în secțiunea Sesiuni Active!');
    } catch (err) {
      toast.error('Eroare la redeschiderea prezenței.');
    }
  };

  const handleConfirmFinalize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || isFinalizing) return;

    const fallbackHours = parseFloat(eventDurationInput) || 2;
    if (fallbackHours <= 0) {
      toast.error('Te rugăm să introduci o durată validă în ore (ex: 2.5).');
      return;
    }

    setIsFinalizing(true);
    try {
      const activeMembers = members.filter(m => !isSystemAccount(m) && m.role !== 'admin');
      
      // Auto-fill unspecified members as unexcused so no volunteer is left unassigned
      const updatedRsvps = { ...(selectedEvent.rsvps || {}) };
      for (const m of activeMembers) {
        if (!updatedRsvps[m.id] || updatedRsvps[m.id] === 'none') {
          updatedRsvps[m.id] = 'unexcused';
        }
      }

      const presentMembers = activeMembers.filter(m => updatedRsvps[m.id] === 'present');
      const committees = selectedEvent.committees
        ? Object.entries(selectedEvent.committees)
            .filter(([id, c]) => id !== '__shiftsMeta' && c && typeof c === 'object')
            .map(([, c]) => c)
        : [];

      // Orele/proiectele DEJA creditate fiecărui membru pentru acest eveniment sunt memorate în
      // committees.__shiftsMeta.credited și NU se șterg la redeschidere. Astfel, o nouă finalizare adaugă doar diferența
      // (înainte, redeschiderea ștergea semnalul "deja închis" și orele se adăugau a doua oară).
      const existingMeta: any = (selectedEvent.committees as any)?.__shiftsMeta || {};
      const hasCreditMap = existingMeta && typeof existingMeta.credited === 'object' && existingMeta.credited !== null;
      const creditedMap: Record<string, { hours: number; project: number }> = hasCreditMap ? { ...existingMeta.credited } : {};
      // Evenimente închise înainte de această corecție (fără hartă): presupunem creditul legacy din starea curentă
      const legacyClosed = !hasCreditMap && Boolean(selectedEvent.attendanceClosed);
      const prevDuration = Number(selectedEvent.durationHours) || 0;

      const membersToUpdateInDb: Array<{ id: string; payload: Record<string, any>; updatedMemberObj: any }> = [];

      for (const member of activeMembers) {
        const rsvp = updatedRsvps[member.id];
        const prevRsvp = selectedEvent.rsvps?.[member.id] || 'none';
        const currentStats = member.stats || {};
        
        const p = member.presences || 0;
        const exc = member.excusedAbsences || 0;
        let unexc = member.unexcusedAbsences || 0;

        let hasChanged = false;

        // If member was unspecified before, now marked unexcused
        if (prevRsvp === 'none' && rsvp === 'unexcused') {
          unexc += 1;
          hasChanged = true;
        }

        let addedHours = 0;
        let addedProject = 0;

        // Cât a primit deja acest membru pentru eveniment
        let prevCredit = creditedMap[member.id] || { hours: 0, project: 0 };
        if (legacyClosed && prevRsvp === 'present') {
          prevCredit = { hours: prevDuration, project: selectedEvent.type === 'project' ? 1 : 0 };
        }

        let targetHours = 0;
        let targetProject = 0;
        if (rsvp === 'present') {
          const memberCommittees = committees.filter((c: any) => c.members?.includes(member.id));
          targetHours = memberCommittees.length > 0
            ? memberCommittees.reduce((sum: number, c: any) => sum + (Number(c.hours) > 0 ? Number(c.hours) : fallbackHours), 0)
            : fallbackHours;
          targetProject = selectedEvent.type === 'project' ? 1 : 0;
        }

        // Diferența față de ce a primit deja (poate fi negativă dacă a fost mutat din prezent în absent)
        addedHours = targetHours - prevCredit.hours;
        addedProject = targetProject - prevCredit.project;
        if (addedHours !== 0 || addedProject !== 0) {
          hasChanged = true;
        }
        creditedMap[member.id] = { hours: targetHours, project: targetProject };

        if (hasChanged) {
          const newHours = Math.max(0, (Number(currentStats.hours ?? member.hours) || 0) + addedHours);
          const updatedStats = {
            ...currentStats,
            hours: newHours,
            ...(addedProject !== 0 ? { projects: Math.max(0, (Number(currentStats.projects) || 0) + addedProject) } : {})
          };

          const qual = calculateQualification(p, exc, unexc, member.status, member.role);

          const payload = {
            presences: p,
            excusedAbsences: exc,
            unexcusedAbsences: unexc,
            hours: newHours,
            stats: updatedStats,
            attendanceRate: qual.rate,
            qualification: qual.qualification
          };

          const updatedMemberObj = {
            ...member,
            ...payload
          };

          membersToUpdateInDb.push({
            id: member.id,
            payload,
            updatedMemberObj
          });
        }
      }

      // Execute updates in parallel batches of 10 to guarantee fast execution without overloading Supabase
      const BATCH_SIZE = 10;
      for (let i = 0; i < membersToUpdateInDb.length; i += BATCH_SIZE) {
        const chunk = membersToUpdateInDb.slice(i, i + BATCH_SIZE);
        await Promise.all(
          chunk.map(item => updateMemberFields(item.id, item.payload))
        );
      }

      // Update parent React state
      if (onUpdateMember) {
        membersToUpdateInDb.forEach(item => onUpdateMember(item.updatedMemberObj));
      }

      const updatedEvent: EventData = { 
        ...selectedEvent, 
        rsvps: updatedRsvps,
        attendanceClosed: true,
        durationHours: fallbackHours,
        committees: {
          ...(selectedEvent.committees || {}),
          __shiftsMeta: { ...existingMeta, credited: creditedMap },
        } as any,
      };
      await saveEvent(updatedEvent);
      setSelectedEvent(updatedEvent);
      setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
      setShowFinalizeModal(false);
      setViewMode('archive');
      toast.success(`Prezența a fost finalizată și arhivată. Orele de voluntariat au fost înregistrate pentru ${presentMembers.length} membri prezenți.`);
    } catch (err) {
      console.error(err);
      toast.error('Eroare la finalizarea prezenței și adăugarea orelor.');
    } finally {
      setIsFinalizing(false);
    }
  };

  const handleApproveRequest = async (req: AbsenceRequest) => {
    if (selectedEvent?.attendanceClosed) {
      toast.error('Sesiunea este finalizată. Redeschideți prezența pentru a gestiona cererile.');
      return;
    }

    const adminActorName = currentUserObj?.name || currentUserObj?.nickname || (currentUserObj?.username ? `@${currentUserObj.username}` : (isAdmin ? 'Board / Conducere' : 'Sistem'));
    const adminActorId = currentUserObj?.id;
    const adminActorUsername = currentUserObj?.username;

    try {
      const updated: AbsenceRequest = { 
        ...req, 
        status: 'approved' as const, 
        reviewedBy: adminActorName,
        reviewedById: adminActorId,
        reviewedByUsername: adminActorUsername,
        reviewedAt: new Date().toISOString() 
      };
      await saveAbsenceRequest(updated);
      setRequests(prev => prev.map(r => r.id === req.id ? updated : r));

      const member = members.find(m => m.id === req.memberId);
      if (member && selectedEvent) {
        const currentPresence = selectedEvent.rsvps?.[member.id] || 'none';
        if (currentPresence !== 'excused') {
          let newPresences = member.presences || 0;
          let newExcused = member.excusedAbsences || 0;
          let newUnexcused = member.unexcusedAbsences || 0;

          if (currentPresence === 'present') newPresences = Math.max(0, newPresences - 1);
          if (currentPresence === 'excused') newExcused = Math.max(0, newExcused - 1);
          if (currentPresence === 'unexcused' || currentPresence === 'absent') newUnexcused = Math.max(0, newUnexcused - 1);
          newExcused += 1;

          const qual = calculateQualification(newPresences, newExcused, newUnexcused, member.status, member.role);
          const updatedStats = { 
            presences: newPresences, 
            excusedAbsences: newExcused, 
            unexcusedAbsences: newUnexcused,
            attendanceRate: qual.rate,
            qualification: qual.qualification
          };
          const deltas = {
            presencesDelta: newPresences - (member.presences || 0),
            excusedDelta: newExcused - (member.excusedAbsences || 0),
            unexcusedDelta: newUnexcused - (member.unexcusedAbsences || 0),
          };
          await recordAttendance(selectedEvent.id, member.id, 'excused', deltas);
          await updateMemberFields(member.id, { attendanceRate: qual.rate, qualification: qual.qualification });
          
          const updatedEvent = { ...selectedEvent, rsvps: { ...selectedEvent.rsvps, [member.id]: 'excused' } };
          setSelectedEvent(updatedEvent);
          setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
          onUpdateMember({ ...member, ...updatedStats });
        }
      }

      await logScoreAudit({
        id: `audit_app_${req.id}_${Date.now()}`,
        adminId: adminActorId,
        adminName: adminActorName,
        adminUsername: adminActorUsername,
        targetMemberId: req.memberId,
        targetMemberName: member?.name || req.memberName || 'Membru',
        action: 'ABSENCE_APPROVED',
        reason: `Învoire aprobată de ${adminActorName} pentru "${selectedEvent?.title || 'Eveniment'}" (Motiv membru: "${req.reason}")`
      });

      triggerAbsencePushNotification('approved', req.memberId, req.reason);
      toast.success(`Cererea a fost aprobată de ${adminActorName}.`);
    } catch (err) {
      toast.error('Eroare la aprobare.');
    }
  };

  const handleRejectRequest = (req: AbsenceRequest) => {
    if (selectedEvent?.attendanceClosed) {
      toast.error('Sesiunea este finalizată. Redeschideți prezența pentru a gestiona cererile.');
      return;
    }
    setRejectingReq(req);
    setRejectReason('');
  };

  const confirmRejectRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingReq || !rejectReason.trim() || !selectedEvent) return;

    const adminActorName = currentUserObj?.name || currentUserObj?.nickname || (currentUserObj?.username ? `@${currentUserObj.username}` : (isAdmin ? 'Board / Conducere' : 'Sistem'));
    const adminActorId = currentUserObj?.id;
    const adminActorUsername = currentUserObj?.username;

    try {
      const updated: AbsenceRequest = { 
        ...rejectingReq, 
        status: 'rejected' as const, 
        reviewedBy: adminActorName,
        reviewedById: adminActorId,
        reviewedByUsername: adminActorUsername,
        reviewedAt: new Date().toISOString(), 
        rejectReason: rejectReason.trim() 
      };
      await saveAbsenceRequest(updated);
      setRequests(prev => prev.map(r => r.id === rejectingReq.id ? updated : r));

      const member = members.find(m => m.id === rejectingReq.memberId);
      if (member && selectedEvent) {
        const currentPresence = selectedEvent.rsvps?.[member.id] || 'none';
        if (currentPresence === 'excused') {
          const newPresences = member.presences || 0;
          let newExcused = member.excusedAbsences || 0;
          const newUnexcused = member.unexcusedAbsences || 0;

          newExcused = Math.max(0, newExcused - 1);

          const qual = calculateQualification(newPresences, newExcused, newUnexcused, member.status, member.role);
          const updatedStats = { 
            presences: newPresences, 
            excusedAbsences: newExcused, 
            unexcusedAbsences: newUnexcused,
            attendanceRate: qual.rate,
            qualification: qual.qualification
          };
          const deltas = {
            presencesDelta: newPresences - (member.presences || 0),
            excusedDelta: newExcused - (member.excusedAbsences || 0),
            unexcusedDelta: newUnexcused - (member.unexcusedAbsences || 0),
          };
          await recordAttendance(selectedEvent.id, member.id, 'none', deltas);
          await updateMemberFields(member.id, { attendanceRate: qual.rate, qualification: qual.qualification });
          
          const updatedEvent = { ...selectedEvent, rsvps: { ...selectedEvent.rsvps, [member.id]: 'none' } };
          setSelectedEvent(updatedEvent);
          setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
          onUpdateMember({ ...member, ...updatedStats });
        }
      }

      await logScoreAudit({
        id: `audit_rej_${rejectingReq.id}_${Date.now()}`,
        adminId: adminActorId,
        adminName: adminActorName,
        adminUsername: adminActorUsername,
        targetMemberId: rejectingReq.memberId,
        targetMemberName: member?.name || rejectingReq.memberName || 'Membru',
        action: 'ABSENCE_REJECTED',
        reason: `Învoire respinsă de ${adminActorName} pentru "${selectedEvent?.title || 'Eveniment'}" (Motiv respingere: "${rejectReason.trim()}")`
      });

      triggerAbsencePushNotification('rejected', rejectingReq.memberId, rejectReason.trim());
      toast.success(`Cererea a fost respinsă de ${adminActorName}.`);
      setRejectingReq(null);
      setRejectReason('');
    } catch (err) {
      toast.error('Eroare la respingere.');
    }
  };

  const handleRevertRequestForMember = async (memberId: string) => {
    if (!selectedEvent) return;
    const req = requests.find(r => r.memberId === memberId && r.eventId === selectedEvent.id);
    if (req) {
      try {
        await deleteAbsenceRequest(req.id);
        setRequests(prev => prev.filter(r => r.id !== req.id));

        const member = members.find(m => m.id === req.memberId);
        if (member && selectedEvent) {
          const currentPresence = selectedEvent.rsvps?.[member.id] || 'none';
          if (currentPresence === 'excused') {
            const newPresences = member.presences || 0;
            const newExcused = Math.max(0, (member.excusedAbsences || 0) - 1);
            const newUnexcused = member.unexcusedAbsences || 0;

            const qual = calculateQualification(newPresences, newExcused, newUnexcused, member.status, member.role);
            const updatedStats = { 
              presences: newPresences, 
              excusedAbsences: newExcused, 
              unexcusedAbsences: newUnexcused,
              attendanceRate: qual.rate,
              qualification: qual.qualification
            };
            const deltas = {
              presencesDelta: 0,
              excusedDelta: newExcused - (member.excusedAbsences || 0),
              unexcusedDelta: 0,
            };
            await recordAttendance(selectedEvent.id, member.id, 'none', deltas);
            await updateMemberFields(member.id, { attendanceRate: qual.rate, qualification: qual.qualification });
            
            const updatedEvent = { ...selectedEvent, rsvps: { ...selectedEvent.rsvps, [member.id]: 'none' } };
            setSelectedEvent(updatedEvent);
            setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
            onUpdateMember({ ...member, ...updatedStats });
          }
        }
        toast.success('Motivarea a fost anulată.');
      } catch (err) {
        toast.error('Eroare la anularea motivării.');
      }
    } else {
      const member = members.find(m => m.id === memberId);
      if (member) {
        try {
          const currentPresence = selectedEvent.rsvps?.[memberId] || 'none';
          if (currentPresence === 'excused') {
            const newPresences = member.presences || 0;
            const newExcused = Math.max(0, (member.excusedAbsences || 0) - 1);
            const newUnexcused = member.unexcusedAbsences || 0;

            const qual = calculateQualification(newPresences, newExcused, newUnexcused, member.status, member.role);
            const updatedStats = { 
              presences: newPresences, 
              excusedAbsences: newExcused, 
              unexcusedAbsences: newUnexcused,
              attendanceRate: qual.rate,
              qualification: qual.qualification
            };
            const deltas = {
              presencesDelta: 0,
              excusedDelta: newExcused - (member.excusedAbsences || 0),
              unexcusedDelta: 0,
            };
            await recordAttendance(selectedEvent.id, member.id, 'none', deltas);
            await updateMemberFields(member.id, { attendanceRate: qual.rate, qualification: qual.qualification });
            
            const updatedEvent = { ...selectedEvent, rsvps: { ...selectedEvent.rsvps, [member.id]: 'none' } };
            setSelectedEvent(updatedEvent);
            setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
            onUpdateMember({ ...member, ...updatedStats });
            toast.success('Motivarea a fost anulată!');
          }
        } catch (err) {
          toast.error('Eroare la anularea motivării.');
        }
      }
    }
  };

  const handleMarkAttendance = async (memberId: string, presenceType: 'present' | 'absent' | 'excused' | 'unexcused') => {
    if (!selectedEvent) return;

    if (selectedEvent.attendanceClosed) {
      toast.error('Această sesiune de prezență este finalizată și nu mai poate fi modificată.');
      return;
    }
    
    const eventDateTime = new Date(`${selectedEvent.date}T${selectedEvent.time}`).getTime();
    const isTimeLocked = Date.now() < eventDateTime;

    if (!isAdmin && isTimeLocked) {
      toast.error('Prezențele se pot marca doar după ora evenimentului.');
      return;
    }

    const member = members.find(m => m.id === memberId);
    if (!member) return;

    const currentPresence = selectedEvent.rsvps?.[memberId] || 'none';
    const finalType = currentPresence === presenceType ? 'none' : presenceType;

    let newPresences = member.presences || 0;
    let newExcused = member.excusedAbsences || 0;
    let newUnexcused = member.unexcusedAbsences || 0;

    if (currentPresence === 'present') newPresences = Math.max(0, newPresences - 1);
    if (currentPresence === 'excused') newExcused = Math.max(0, newExcused - 1);
    if (currentPresence === 'unexcused' || currentPresence === 'absent') newUnexcused = Math.max(0, newUnexcused - 1);

    if (finalType === 'present') newPresences += 1;
    if (finalType === 'excused') newExcused += 1;
    if (finalType === 'absent' || finalType === 'unexcused') newUnexcused += 1;

    const qual = calculateQualification(newPresences, newExcused, newUnexcused, member.status, member.role);
    const updatedStats = { 
      presences: newPresences, 
      excusedAbsences: newExcused, 
      unexcusedAbsences: newUnexcused,
      attendanceRate: qual.rate,
      qualification: qual.qualification
    };
    const deltas = {
      presencesDelta: newPresences - (member.presences || 0),
      excusedDelta: newExcused - (member.excusedAbsences || 0),
      unexcusedDelta: newUnexcused - (member.unexcusedAbsences || 0),
    };

    try {
      await recordAttendance(selectedEvent.id, memberId, finalType, deltas);
      await updateMemberFields(memberId, { attendanceRate: qual.rate, qualification: qual.qualification });
      const updatedEvent = { ...selectedEvent, rsvps: { ...selectedEvent.rsvps, [memberId]: finalType } };
      setSelectedEvent(updatedEvent);
      setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
      onUpdateMember({ ...member, ...updatedStats });
      toast.success(
        finalType === 'present' ? `Prezență: ${member.name} (Prezent)` :
        finalType === 'excused' ? `Învoire: ${member.name} (Motivat)` :
        finalType === 'unexcused' || finalType === 'absent' ? `Absență: ${member.name} (Absent Nemotivat)` :
        `Status resetat pentru ${member.name}`
      );
    } catch (err) {
      toast.error('Eroare la marcarea prezenței.');
    }
  };

  // Extract event committees if any exist
  const eventCommittees = useMemo(() => {
    if (!selectedEvent || !selectedEvent.committees) return [];
    return Object.entries(selectedEvent.committees)
      .filter(([key]) => key !== '__shiftsMeta')
      .map(([id, c]) => ({
        id,
        name: c.name || 'Comitet',
        description: c.description || '',
        members: c.members || [],
        hours: c.hours
      }));
  }, [selectedEvent]);

  // Target volunteers (all non-admin club members)
  const activeVolunteers = useMemo(() => {
    return members
      .filter(m => !isSystemAccount(m) && m.role !== 'admin')
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ro', { sensitivity: 'base' }));
  }, [members]);

  const unassignedVolunteersCount = useMemo(() => {
    return activeVolunteers.filter(m => !eventCommittees.some(c => c.members?.includes(m.id))).length;
  }, [activeVolunteers, eventCommittees]);

  // Live session statistics
  const sessionStats = useMemo(() => {
    if (!selectedEvent) return { total: 0, present: 0, excused: 0, unexcused: 0, unspecified: 0 };
    const total = activeVolunteers.length;
    let present = 0;
    let excused = 0;
    let unexcused = 0;
    let unspecified = 0;

    activeVolunteers.forEach(m => {
      const r = selectedEvent.rsvps?.[m.id] || 'none';
      if (r === 'present') present++;
      else if (r === 'excused') excused++;
      else if (r === 'unexcused' || r === 'absent') unexcused++;
      else unspecified++;
    });

    return { total, present, excused, unexcused, unspecified };
  }, [selectedEvent, activeVolunteers]);

  // Filtered volunteers for the active table
  const filteredActiveVolunteers = useMemo(() => {
    return activeVolunteers.filter(m => {
      // 1. Search term
      if (volunteerSearch.trim()) {
        const query = normalizeDiacritics(volunteerSearch.trim().toLowerCase());
        const name = normalizeDiacritics((m.name || '').toLowerCase());
        const nick = normalizeDiacritics((m.nickname || m.username || '').toLowerCase());
        if (!name.includes(query) && !nick.includes(query)) return false;
      }

      // 2. Committee filter
      if (selectedCommitteeFilter !== 'all') {
        if (selectedCommitteeFilter === '__unassigned__') {
          const inAny = eventCommittees.some(c => c.members?.includes(m.id));
          if (inAny) return false;
        } else {
          const com = eventCommittees.find(c => c.id === selectedCommitteeFilter);
          if (!com || !com.members?.includes(m.id)) return false;
        }
      }

      // 3. Status filter
      if (memberStatusFilter !== 'all') {
        const rsvp = selectedEvent?.rsvps?.[m.id] || 'none';
        if (memberStatusFilter === 'present' && rsvp !== 'present') return false;
        if (memberStatusFilter === 'excused' && rsvp !== 'excused') return false;
        if (memberStatusFilter === 'unexcused' && rsvp !== 'unexcused' && rsvp !== 'absent') return false;
        if (memberStatusFilter === 'none' && rsvp !== 'none') return false;
      }

      return true;
    });
  }, [activeVolunteers, volunteerSearch, selectedCommitteeFilter, memberStatusFilter, eventCommittees, selectedEvent]);

  // Batch action handler
  const handleBatchMark = async (targetType: 'present' | 'unexcused' | 'none', onlyUnspecified = false) => {
    if (!selectedEvent || selectedEvent.attendanceClosed) return;

    const targets = filteredActiveVolunteers.filter(m => {
      const cur = selectedEvent.rsvps?.[m.id] || 'none';
      if (onlyUnspecified) return cur === 'none';
      return cur !== targetType;
    });

    if (targets.length === 0) {
      toast.info('Nu există voluntari de actualizat pentru această selecție.');
      return;
    }

    const newRsvps = { ...(selectedEvent.rsvps || {}) };
    for (const m of targets) {
      newRsvps[m.id] = targetType;
    }

    try {
      const updatedEvent: EventData = { ...selectedEvent, rsvps: newRsvps };
      await saveEvent(updatedEvent);
      setSelectedEvent(updatedEvent);
      setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));

      const updates: Array<{ id: string; payload: any; memberObj: any }> = [];

      for (const m of targets) {
        const cur = selectedEvent.rsvps?.[m.id] || 'none';
        let p = m.presences || 0;
        let exc = m.excusedAbsences || 0;
        let unexc = m.unexcusedAbsences || 0;

        if (cur === 'present') p = Math.max(0, p - 1);
        if (cur === 'excused') exc = Math.max(0, exc - 1);
        if (cur === 'absent' || cur === 'unexcused') unexc = Math.max(0, unexc - 1);

        if (targetType === 'present') p += 1;
        if (targetType === 'unexcused') unexc += 1;

        const qual = calculateQualification(p, exc, unexc, m.status, m.role);
        const payload = { 
          presences: p, 
          excusedAbsences: exc, 
          unexcusedAbsences: unexc,
          attendanceRate: qual.rate,
          qualification: qual.qualification
        };
        updates.push({ id: m.id, payload, memberObj: { ...m, ...payload } });
      }

      // Parallel updates in chunks of 10
      const BATCH_SIZE = 10;
      for (let i = 0; i < updates.length; i += BATCH_SIZE) {
        const chunk = updates.slice(i, i + BATCH_SIZE);
        await Promise.all(chunk.map(u => updateMemberFields(u.id, u.payload)));
      }

      if (onUpdateMember) {
        updates.forEach(u => onUpdateMember(u.memberObj));
      }

      toast.success(`Au fost actualizați ${targets.length} voluntari!`);
    } catch (err) {
      console.error(err);
      toast.error('Eroare la salvarea în masă a prezenței.');
    }
  };

  const isTimeLocked = selectedEvent ? Date.now() < new Date(`${selectedEvent.date}T${selectedEvent.time}`).getTime() : false;
  const pendingRequestsCount = requests.filter(r => r.status === 'pending').length;

  // Compute archive targeted members and detailed statistics
  const targetArchiveMembers = useMemo(() => {
    if (!selectedEvent) return [];
    return members
      .filter(m => !isSystemAccount(m) && m.role !== 'admin')
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ro', { sensitivity: 'base' }));
  }, [members, selectedEvent]);

  const archiveStats = useMemo(() => {
    if (!selectedEvent) return { present: [], excused: [], absent: [], rate: 0, total: 0 };
    const present = targetArchiveMembers.filter(m => (selectedEvent.rsvps?.[m.id]) === 'present');
    const excused = targetArchiveMembers.filter(m => (selectedEvent.rsvps?.[m.id]) === 'excused');
    const absent = targetArchiveMembers.filter(m => {
      const r = selectedEvent.rsvps?.[m.id] || 'none';
      return r === 'absent' || r === 'unexcused' || r === 'none';
    });
    const total = targetArchiveMembers.length;
    const rate = total > 0 ? Math.round((present.length / total) * 100) : 0;
    return { present, excused, absent, rate, total };
  }, [targetArchiveMembers, selectedEvent]);

  const filteredArchiveMembers = useMemo(() => {
    return targetArchiveMembers.filter(m => {
      const rsvp = selectedEvent?.rsvps?.[m.id] || 'none';
      const isPresent = rsvp === 'present';
      const isExcused = rsvp === 'excused';
      const isAbsent = rsvp === 'absent' || rsvp === 'unexcused' || rsvp === 'none';

      if (archiveFilter === 'present' && !isPresent) return false;
      if (archiveFilter === 'excused' && !isExcused) return false;
      if (archiveFilter === 'absent' && !isAbsent) return false;

      const q = normalizeDiacritics(archiveSearch);
      if (q) {
        const matchName = normalizeDiacritics(m.name).includes(q);
        const matchNick = normalizeDiacritics(m.nickname).includes(q);
        const matchRole = normalizeDiacritics(m.role).includes(q);
        const matchComm = normalizeDiacritics(m.committee).includes(q);
        return matchName || matchNick || matchRole || matchComm;
      }
      return true;
    });
  }, [targetArchiveMembers, selectedEvent, archiveFilter, archiveSearch]);

  if (!isAdmin) {
    return (
      <MemberAttendanceView 
        member={members.find(m => m.id === currentUserId)}
        events={events}
        currentUserId={currentUserId || ''}
        preselectedEventId={preselectedEventId}
      />
    );
  }

  return (
    <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-4 sm:p-6 shadow-xs flex flex-col h-full min-h-[500px] font-[family-name:var(--font-ui)]">
      
      {/* Top Header & Mode Navigation Toggle */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6 pb-5 border-b border-[color:var(--line)]">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Gestionare Prezențe</h2>
            <span className="px-2.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink)] font-bold text-xs font-[family-name:var(--font-ui)] border border-[color:var(--line)]">
              {viewMode === 'active' ? 'Catalog Activ' : 'Arhivă Încheiate'}
            </span>
          </div>
        </div>

        {/* Section Switcher Tabs: Active vs Archive */}
        <div className="flex items-center gap-1.5 p-1 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)] shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleSwitchViewMode('active')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-2 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'active'
                ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper)]'
            }`}
          >
            <Clock size={14} />
            <span>Sesiuni active</span>
            <span className={`px-1.5 py-0.2 rounded-[4px] text-[11px] font-[family-name:var(--font-ui)] tabular-nums font-bold ${
              viewMode === 'active' ? 'bg-[color:var(--paper-card)] text-[color:var(--rotary-blue)]' : 'bg-[color:var(--line)] text-[color:var(--ink)]'
            }`}>
              {activeSessions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchViewMode('archive')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-2 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'archive'
                ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper)]'
            }`}
          >
            <Archive size={14} />
            <span>Arhivă</span>
            <span className={`px-1.5 py-0.2 rounded-[4px] text-[11px] font-[family-name:var(--font-ui)] tabular-nums font-bold ${
              viewMode === 'archive' ? 'bg-[color:var(--paper-card)] text-[color:var(--rotary-blue)]' : 'bg-[color:var(--line)] text-[color:var(--ink)]'
            }`}>
              {archivedSessions.length}
            </span>
          </button>
        </div>
      </div>

      {/* Event Selector for Current Mode */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-6 bg-[color:var(--paper)] p-3.5 sm:p-4 rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)] mr-2">
            {viewMode === 'active' ? (
              <>
                <Clock size={16} className="text-[color:var(--rotary-blue)]" />
                <span>Sesiune Activă:</span>
              </>
            ) : (
              <>
                <Archive size={16} className="text-[color:var(--warn)]" />
                <span>Raport Arhivă:</span>
              </>
            )}
          </div>

          {/* Type Filter Pills (Toate / Ședințe / Proiecte) */}
          <div className="flex items-center gap-1 bg-[color:var(--paper-card)] p-0.5 rounded-[4px] border border-[color:var(--line)] text-[11px] font-[family-name:var(--font-ui)] font-bold">
            <button
              type="button"
              onClick={() => setSessionTypeFilter('all')}
              className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer ${
                sessionTypeFilter === 'all'
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              Toate ({viewMode === 'active' ? activeSessions.length : archivedSessions.length})
            </button>
            <button
              type="button"
              onClick={() => setSessionTypeFilter('meeting')}
              className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer ${
                sessionTypeFilter === 'meeting'
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              Ședințe ({viewMode === 'active' ? activeMeetings.length : archivedMeetings.length})
            </button>
            <button
              type="button"
              onClick={() => setSessionTypeFilter('project')}
              className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer ${
                sessionTypeFilter === 'project'
                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              Proiecte ({viewMode === 'active' ? activeSessions.filter(e => e.type === 'project').length : archivedSessions.filter(e => e.type === 'project').length})
            </button>
          </div>
        </div>

        <div className="relative w-full md:w-96 shrink-0 font-[family-name:var(--font-ui)]">
          {loadingEvents ? (
            <div className="w-full p-2.5 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] text-xs font-semibold opacity-50">
              Se încarcă lista...
            </div>
          ) : (
            <>
              <select 
                className="w-full px-3.5 py-2 rounded-[4px] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:var(--paper-card)] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] appearance-none font-[family-name:var(--font-ui)] cursor-pointer pr-9"
                onChange={(e) => {
                  const ev = events.find(x => x.id === e.target.value);
                  setSelectedEvent(ev || null);
                  setActiveTab('attendance');
                }}
                value={selectedEvent?.id || ''}
              >
                <option value="">
                  {viewMode === 'active' ? '-- Alege o sesiune activă --' : '-- Alege un raport încheiat --'}
                </option>
                {displayedSessions.map(e => (
                  <option key={e.id} value={e.id}>
                    [{e.type === 'project' ? 'Proiect' : e.type === 'meeting' ? 'Ședință' : 'Eveniment'}] {e.title} ({new Date(e.date).toLocaleDateString('ro-RO')} · {e.time})
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)] pointer-events-none" size={16} />
            </>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. ACTIVE SESSIONS VIEW (Taking attendance, requests review, WhatsApp)    */}
      {/* ========================================================================= */}
      {viewMode === 'active' && (
        <>
          {activeSessions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-[color:var(--line)] rounded-[4px] p-8 sm:p-12 text-center bg-[color:var(--paper)] font-[family-name:var(--font-ui)]">
              <CheckCircle2 size={30} className="text-[color:var(--ok)] mb-3" />
              <h3 className="text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-1">Nicio prezență deschisă</h3>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] max-w-md mb-5 font-[family-name:var(--font-ui)]">
                Toate prezențele anterioare sunt finalizate și arhivate.
              </p>
              <button
                type="button"
                onClick={() => handleSwitchViewMode('archive')}
                className="px-4 py-2.5 btn-civic-secondary text-xs font-[family-name:var(--font-ui)] flex items-center gap-2 cursor-pointer"
              >
                <Archive size={14} />
                <span>Consultă Arhiva & Istoricul Prezențelor ({archivedSessions.length})</span>
              </button>
            </div>
          ) : !selectedEvent || selectedEvent.attendanceClosed ? (
            <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-[color:var(--line)] rounded-[4px] p-8 text-center bg-[color:var(--paper)]">
              <p className="text-[color:var(--ink-soft)] font-bold text-xs sm:text-sm font-[family-name:var(--font-ui)] mb-2">
                Alege o sesiune activă din meniul de mai sus
              </p>
              <p className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Sunt disponibile {activeSessions.length} sesiuni deschise pentru marcare.</p>
            </div>
          ) : (
            <motion.div 
              key={selectedEvent.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col flex-1"
            >
              {isTimeLocked && !isAdmin && (
                <div className="bg-[color:var(--paper)] border border-[color:var(--line)] text-[color:var(--warn)] p-4 rounded-[4px] mb-4 flex items-start gap-3 shrink-0 font-[family-name:var(--font-ui)]">
                  <Clock className="mt-0.5 shrink-0 text-[color:var(--warn)]" size={18} />
                  <div>
                    <p className="text-xs sm:text-sm font-bold font-[family-name:var(--font-ui)]">Time Lock Activ</p>
                    <p className="text-xs opacity-85 mt-0.5 font-[family-name:var(--font-ui)]">
                      Evenimentul este programat pentru <strong>{new Date(selectedEvent.date).toLocaleDateString('ro-RO')} ora {selectedEvent.time}</strong>. Prezențele se pot marca după începerea sesiunii.
                    </p>
                  </div>
                </div>
              )}

              {/* Action Toolbar */}
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2.5 mb-4 shrink-0 border-b border-[color:var(--line)] pb-3 font-[family-name:var(--font-ui)]">
                <div className="flex flex-wrap items-center gap-2">
                  <button 
                    type="button"
                    onClick={() => setActiveTab('attendance')}
                    className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'attendance'
                        ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                        : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
                    }`}
                  >
                    Catalog Prezențe ({sessionStats.present}/{sessionStats.total})
                  </button>
                  <button 
                    type="button"
                    onClick={() => setActiveTab('requests')}
                    className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      activeTab === 'requests'
                        ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                        : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
                    }`}
                  >
                    <span>Cereri Învoire</span>
                    {pendingRequestsCount > 0 && (
                      <span className="bg-[color:var(--bad)] text-[color:var(--paper-card)] text-xs font-bold px-1.5 py-0.2 rounded-[4px] font-[family-name:var(--font-ui)] tabular-nums">{pendingRequestsCount}</span>
                    )}
                  </button>
                  <button
                    onClick={() => { setWhatsappSearchTerm(''); setShowWhatsappModal(true); }}
                    className="px-3 py-1.5 rounded-[4px] text-xs font-bold bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <MessageSquare size={13} /> Confirmat WhatsApp
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleOpenFinalizeModal}
                    className="px-3.5 py-1.5 btn-civic-danger text-xs font-[family-name:var(--font-ui)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock size={13} /> Finalizează & Salvează
                  </button>
                </div>
              </div>

              {/* Attendance Table or Requests List */}
              <div className="flex-1 bg-[color:var(--paper-card)] rounded-[4px] border border-[color:var(--line)] shadow-xs overflow-hidden flex flex-col font-[family-name:var(--font-ui)]">
                {activeTab === 'attendance' && (
                  <div className="flex flex-col h-full font-[family-name:var(--font-ui)] flex-1 overflow-hidden">
                    
                    {/* Active Session Info & Controls Header */}
                    <div className="p-3 sm:p-4 bg-[color:var(--paper)] border-b border-[color:var(--line)] space-y-3 shrink-0">
                      
                      {/* Search and Batch Actions Row */}
                      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
                        
                        {/* Quick Search */}
                        <div className="relative flex-1 max-w-md">
                          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)]" />
                          <input
                            type="text"
                            value={volunteerSearch}
                            onChange={e => setVolunteerSearch(e.target.value)}
                            placeholder="Caută voluntar după nume sau nickname..."
                            className="w-full pl-9 pr-8 py-1.5 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-xs text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                          />
                          {volunteerSearch && (
                            <button
                              type="button"
                              onClick={() => setVolunteerSearch('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)] hover:text-[color:var(--ink-soft)] cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        {/* Batch Action Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-[family-name:var(--font-ui)] font-bold">
                          <button
                            type="button"
                            onClick={() => handleBatchMark('present')}
                            className="px-2.5 py-1.5 rounded-[4px] bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                            title="Setează toți voluntarii afișați ca Prezenți"
                          >
                            <Check size={12} /> Toți Prezenți
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBatchMark('unexcused', true)}
                            className="px-2.5 py-1.5 rounded-[4px] bg-[color:var(--bad)] hover:opacity-90 text-[color:var(--paper-card)] transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                            title="Setează voluntarii nespecificați ca Absenți Nemotivați"
                          >
                            <UserX size={12} /> Nespecificați: absenți nemotivați
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBatchMark('none')}
                            className="px-2.5 py-1.5 rounded-[4px] bg-[color:var(--line)] hover:opacity-80 text-[color:var(--ink)] transition-colors cursor-pointer flex items-center gap-1"
                            title="Resetează statusul la Nespecificat pentru voluntarii afișați"
                          >
                            <RotateCcw size={12} /> Resetează
                          </button>
                        </div>
                      </div>

                      {/* Filter by Committee Pills (if project has committees) */}
                      {eventCommittees.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] mr-1">Departamente:</span>
                          <button
                            type="button"
                            onClick={() => setSelectedCommitteeFilter('all')}
                            className={`px-2.5 py-0.5 rounded-[4px] text-xs font-[family-name:var(--font-ui)] font-bold transition-colors cursor-pointer ${
                              selectedCommitteeFilter === 'all'
                                ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                                : 'bg-[color:var(--paper-card)] text-[color:var(--ink-soft)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
                            }`}
                          >
                            Toți Voluntarii ({activeVolunteers.length})
                          </button>
                          {eventCommittees.map(c => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedCommitteeFilter(c.id)}
                              className={`px-2.5 py-0.5 rounded-[4px] text-xs font-[family-name:var(--font-ui)] font-bold transition-colors cursor-pointer ${
                                selectedCommitteeFilter === c.id
                                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                                  : 'bg-[color:var(--paper-card)] text-[color:var(--ink-soft)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
                              }`}
                            >
                              {c.name} ({c.members?.length || 0})
                            </button>
                          ))}
                          {unassignedVolunteersCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedCommitteeFilter('__unassigned__')}
                              className={`px-2.5 py-0.5 rounded-[4px] text-xs font-[family-name:var(--font-ui)] font-bold transition-colors cursor-pointer ${
                                selectedCommitteeFilter === '__unassigned__'
                                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                                  : 'bg-[color:var(--paper-card)] text-[color:var(--ink-soft)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
                              }`}
                            >
                              Fără Departament ({unassignedVolunteersCount})
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                          <Info size={13} className="text-[color:var(--rotary-blue)] shrink-0" />
                          <span>Catalog deschis pentru toți cei <strong>{activeVolunteers.length} voluntari</strong> din club. Poți marca prezența direct sau în masă.</span>
                        </div>
                      )}

                      {/* Status Filter Badges */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[color:var(--line)] text-xs font-[family-name:var(--font-ui)] font-bold">
                        <span className="text-[11px] font-bold text-[color:var(--ink-soft)] mr-1">Status:</span>
                        <button
                          type="button"
                          onClick={() => setMemberStatusFilter('all')}
                          className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                            memberStatusFilter === 'all'
                              ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                              : 'bg-[color:var(--paper-card)] text-[color:var(--ink-soft)] border border-[color:var(--line)]'
                          }`}
                        >
                          Toți ({sessionStats.total})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemberStatusFilter('present')}
                          className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                            memberStatusFilter === 'present'
                              ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                              : 'bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)]'
                          }`}
                        >
                          Prezenți ({sessionStats.present})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemberStatusFilter('excused')}
                          className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                            memberStatusFilter === 'excused'
                              ? 'bg-[color:var(--warn)] text-[color:var(--ink)]'
                              : 'bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)]'
                          }`}
                        >
                          Motivați ({sessionStats.excused})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemberStatusFilter('unexcused')}
                          className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                            memberStatusFilter === 'unexcused'
                              ? 'bg-[color:var(--bad)] text-[color:var(--paper-card)]'
                              : 'bg-[color:var(--paper)] text-[color:var(--bad)] border border-[color:var(--line)]'
                          }`}
                        >
                          Absenți Nemotivați ({sessionStats.unexcused})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemberStatusFilter('none')}
                          className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                            memberStatusFilter === 'none'
                              ? 'bg-[color:var(--ink-soft)] text-[color:var(--paper-card)]'
                              : 'bg-[color:var(--paper)] text-[color:var(--ink)] border border-[color:var(--line)]'
                          }`}
                        >
                          Nespecificați ({sessionStats.unspecified})
                        </button>
                      </div>
                    </div>

                    {/* Volunteer List Table */}
                    <div className="overflow-y-auto scrollbar-thin p-3 sm:p-4 font-[family-name:var(--font-ui)] flex-1">
                      {filteredActiveVolunteers.length === 0 ? (
                        <div className="text-center py-12">
                          <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-medium">Nu a fost găsit niciun voluntar conform filtrelor selectate.</p>
                          <button
                            type="button"
                            onClick={() => { setVolunteerSearch(''); setSelectedCommitteeFilter('all'); setMemberStatusFilter('all'); }}
                            className="mt-2 text-xs font-bold text-[color:var(--rotary-blue)] hover:underline cursor-pointer"
                          >
                            Resetează filtrele
                          </button>
                        </div>
                      ) : (
                        <Table>
                          <TableHeader className="sticky top-0 z-10 bg-[color:var(--paper)] font-[family-name:var(--font-ui)]">
                            <TableRow>
                              <TableHead className="py-2.5 px-3 font-bold text-xs uppercase tracking-wide">Membru Voluntar</TableHead>
                              <TableHead className="py-2.5 px-3 font-bold text-xs uppercase tracking-wide hidden md:table-cell">Comitet / Rol</TableHead>
                              <TableHead className="py-2.5 px-3 font-bold text-xs uppercase tracking-wide">Status Curent</TableHead>
                              <TableHead className="py-2.5 px-3 text-right font-bold text-xs uppercase tracking-wide">Acțiuni Prezență</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredActiveVolunteers.map(m => {
                              const rawStatus = selectedEvent.rsvps?.[m.id] || 'none';
                              const status = rawStatus === 'absent' ? 'unexcused' : rawStatus;
                              const isButtonLocked = !isAdmin && isTimeLocked;

                              // Check which event committees this member belongs to
                              const memberProjectCommittees = eventCommittees.filter(c => c.members?.includes(m.id));

                              return (
                                <TableRow key={m.id} className="hover:bg-[color:var(--paper)]">
                                  
                                  {/* Member Info */}
                                  <TableCell className="py-2.5 px-3">
                                    <div className="flex items-center gap-3">
                                      <img 
                                        src={m.avatar || fallbackAvatar(m.name)} 
                                        className="w-8 h-8 rounded-[4px] border border-[color:var(--line)] shrink-0 object-cover" 
                                        alt="" 
                                      />
                                      <div className="min-w-0">
                                        <div className="font-bold text-xs sm:text-sm text-[color:var(--ink)] font-[family-name:var(--font-ui)] truncate">
                                          {m.name}
                                        </div>
                                        <div className="text-[11px] text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums truncate">
                                          {m.nickname || m.username || 'Voluntar'}
                                          {m.committee ? ` • ${m.committee}` : ''}
                                        </div>
                                      </div>
                                    </div>
                                  </TableCell>

                                  {/* Project Committee / Role */}
                                  <TableCell className="py-2.5 px-3 hidden md:table-cell">
                                    {memberProjectCommittees.length > 0 ? (
                                      <div className="flex flex-wrap gap-1">
                                        {memberProjectCommittees.map(c => (
                                          <span key={c.id} className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                                            {c.name}
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-[11px] text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                                        {m.committee || 'General'}
                                      </span>
                                    )}
                                  </TableCell>

                                  {/* Current Status Badge */}
                                  <TableCell className="py-2.5 px-3">
                                    <span className={`px-2 py-0.5 rounded-[4px] text-[11px] font-bold font-[family-name:var(--font-ui)] inline-flex items-center gap-1 ${
                                      status === 'present' ? 'bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)]' :
                                      status === 'excused' ? 'bg-[color:var(--paper)] text-[color:var(--warn)] border border-[color:var(--line)]' :
                                      status === 'unexcused' ? 'bg-[color:var(--paper)] text-[color:var(--bad)] border border-[color:var(--line)]' :
                                      'bg-[color:var(--paper)] text-[color:var(--ink-soft)] border border-[color:var(--line)]'
                                    }`}>
                                      {status === 'present' && <Check size={11} />}
                                      {status === 'excused' && <Clock size={11} />}
                                      {status === 'unexcused' && <UserX size={11} />}
                                      {status === 'present' ? 'Prezent' :
                                       status === 'excused' ? 'Motivat' :
                                       status === 'unexcused' ? 'Absent Nemotivat' : 'Nespecificat'}
                                    </span>
                                  </TableCell>

                                  {/* Action Buttons: Prezent / Motivat / Absent Nemotivat */}
                                  <TableCell className="py-2.5 px-3 text-right">
                                    <div className="flex items-center justify-end gap-1.5 font-[family-name:var(--font-ui)]">
                                      
                                      {/* Prezent Button */}
                                      <button 
                                        disabled={isButtonLocked}
                                        onClick={() => handleMarkAttendance(m.id, 'present')}
                                        className={`px-2.5 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                                          status === 'present' 
                                            ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] font-bold shadow-xs ring-2 ring-[color:var(--ok)] border border-[color:var(--ok)]' 
                                            : 'bg-[color:var(--paper)] text-[color:var(--ok)] hover:bg-[color:var(--line)] border border-[color:var(--line)]'
                                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                                        title={status === 'present' ? 'Apasă din nou pentru a reseta' : 'Marchează ca Prezent'}
                                      >
                                        Prezent
                                      </button>

                                      {/* Motivat Button */}
                                      <button 
                                        disabled={isButtonLocked}
                                        onClick={() => handleMarkAttendance(m.id, 'excused')}
                                        className={`px-2.5 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                                          status === 'excused' 
                                            ? 'bg-[color:var(--warn)] text-[color:var(--ink)] font-bold shadow-xs ring-2 ring-[color:var(--warn)] border border-[color:var(--warn)]' 
                                            : 'bg-[color:var(--paper)] text-[color:var(--warn)] hover:bg-[color:var(--line)] border border-[color:var(--line)]'
                                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                                        title={status === 'excused' ? 'Apasă din nou pentru a reseta' : 'Marchează ca Motivat (Învoit)'}
                                      >
                                        Motivat
                                      </button>

                                      {/* Absent Nemotivat Button */}
                                      <button 
                                        disabled={isButtonLocked}
                                        onClick={() => handleMarkAttendance(m.id, 'unexcused')}
                                        className={`px-2.5 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                                          status === 'unexcused' 
                                            ? 'bg-[color:var(--bad)] text-[color:var(--paper-card)] font-bold shadow-xs ring-2 ring-[color:var(--bad)] border border-[color:var(--bad)]' 
                                            : 'bg-[color:var(--paper)] text-[color:var(--bad)] hover:bg-[color:var(--line)] border border-[color:var(--line)]'
                                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                                        title={status === 'unexcused' ? 'Apasă din nou pentru a reseta' : 'Marchează ca Absent Nemotivat'}
                                      >
                                        Absent Nemotivat
                                      </button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      )}
                    </div>

                    {/* Table Footer Stats */}
                    <div className="p-2.5 bg-[color:var(--paper)] border-t border-[color:var(--line)] flex items-center justify-between text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums shrink-0">
                      <div>Afișați: <strong>{filteredActiveVolunteers.length}</strong> din <strong>{activeVolunteers.length}</strong> voluntari</div>
                      <div>Prezenți: <strong className="text-[color:var(--ok)]">{sessionStats.present}</strong> · Motivați: <strong className="text-[color:var(--warn)]">{sessionStats.excused}</strong> · Nemotivați: <strong className="text-[color:var(--bad)]">{sessionStats.unexcused}</strong> · Nespecificați: <strong>{sessionStats.unspecified}</strong></div>
                    </div>
                  </div>
                )}

                {activeTab === 'requests' && (
                  <div className="overflow-y-auto scrollbar-thin p-4 sm:p-5 font-[family-name:var(--font-ui)] flex-1">
                    {loadingRequests ? (
                      <div className="flex items-center justify-center p-8 text-xs font-semibold opacity-60">
                        <Loader2 className="animate-spin mr-2" size={16} /> Se încarcă cererile...
                      </div>
                    ) : requests.length === 0 ? (
                      <p className="text-center text-xs sm:text-sm text-[color:var(--ink-soft)] py-10 font-[family-name:var(--font-ui)]">
                        Nu există nicio cerere de învoire depusă pentru această ședință.
                      </p>
                    ) : (
                      <div className="space-y-3 font-[family-name:var(--font-ui)]">
                        {requests.map(req => {
                          const member = members.find(m => m.id === req.memberId);
                          const memberName = member?.name || req.memberName || 'Membru';
                          return (
                            <div key={req.id} className="p-4 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs font-[family-name:var(--font-ui)]">
                              <div className="flex items-start gap-3.5">
                                <img src={member?.avatar || fallbackAvatar(memberName)} className="w-10 h-10 rounded-[4px] border border-[color:var(--line)] shrink-0" alt="" />
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-[color:var(--ink)] text-sm sm:text-base font-[family-name:var(--font-ui)]">{memberName}</span>
                                    <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">{req.timestamp ? new Date(req.timestamp).toLocaleDateString('ro-RO') : ''}</span>
                                  </div>
                                  <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]"><strong>Motiv:</strong> {req.reason}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center font-[family-name:var(--font-ui)]">
                                {req.status === 'pending' ? (
                                  <>
                                    <button
                                      onClick={() => handleApproveRequest(req)}
                                      className="px-3 py-1.5 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                                    >
                                      <Check size={14} /> Aprobă
                                    </button>
                                    <button
                                      onClick={() => handleRejectRequest(req)}
                                      className="px-3 py-1.5 bg-[color:var(--bad)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                                    >
                                      <X size={14} /> Respinge
                                    </button>
                                  </>
                                ) : (
                                  <div className="flex flex-col items-end gap-0.5">
                                    <span className={`px-2.5 py-1 rounded-[4px] text-xs font-bold ${
                                      req.status === 'approved' 
                                        ? 'bg-[color:var(--paper)] text-[color:var(--ok)] border border-[color:var(--line)]' 
                                        : 'bg-[color:var(--paper)] text-[color:var(--bad)] border border-[color:var(--line)]'
                                    }`}>
                                      {req.status === 'approved' ? 'Aprobat' : 'Respins'}
                                    </span>
                                    {req.reviewedBy && (
                                      <span className="text-[10px] text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                                        de {req.reviewedBy}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* 2. ARCHIVE & HISTORY VIEW (Detailed breakdown of who came & WHY)           */}
      {/* ========================================================================= */}
      {viewMode === 'archive' && (
        <>
          {archivedSessions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-[color:var(--line)] rounded-[4px] p-8 sm:p-12 text-center bg-[color:var(--paper)] font-[family-name:var(--font-ui)]">
              <Archive size={30} className="text-[color:var(--ink-soft)] mb-3" />
              <h3 className="text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-1">Arhiva este goală</h3>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] max-w-md mb-5 font-[family-name:var(--font-ui)]">
                Când finalizezi o prezență, raportul complet apare aici.
              </p>
              <button
                type="button"
                onClick={() => handleSwitchViewMode('active')}
                className="px-4 py-2.5 btn-civic-primary text-xs font-[family-name:var(--font-ui)] flex items-center gap-2 cursor-pointer"
              >
                <Clock size={14} />
                <span>Mergi la Sesiuni Active</span>
              </button>
            </div>
          ) : !selectedEvent || !selectedEvent.attendanceClosed ? (
            <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-[color:var(--line)] rounded-[4px] p-8 text-center bg-[color:var(--paper)]">
              <p className="text-[color:var(--ink-soft)] font-bold text-xs sm:text-sm font-[family-name:var(--font-ui)] mb-2">
                Alege un raport încheiat din lista de mai sus
              </p>
              <p className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">{archivedSessions.length} sesiuni arhivate, cu evidența completă.</p>
            </div>
          ) : (
            <motion.div 
              key={selectedEvent.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col flex-1 space-y-6"
            >
              {/* Concluded Header Banner */}
              <div className="bg-[color:var(--paper)] border border-[color:var(--line)] p-4 sm:p-5 rounded-[4px] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 font-[family-name:var(--font-ui)]">
                <div className="flex items-start gap-3.5">
                  <Award size={24} className="text-[color:var(--warn)] shrink-0 mt-0.5" />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="text-lg sm:text-xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
                        {selectedEvent.title}
                      </h3>
                      <span className="px-2 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ok)] text-[11px] font-bold font-[family-name:var(--font-ui)] border border-[color:var(--line)]">
                        Arhivată
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums flex-wrap">
                      <span className="flex items-center gap-1"><Calendar size={13} /> {new Date(selectedEvent.date).toLocaleDateString('ro-RO')}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1"><Clock size={13} /> {selectedEvent.time}</span>
                      {selectedEvent.location && (
                        <>
                          <span>•</span>
                          <span>{selectedEvent.location}</span>
                        </>
                      )}
                      <span>•</span>
                      <span className="font-bold text-[color:var(--ink)]">Durată: {selectedEvent.durationHours || 2} ore / membru</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center font-[family-name:var(--font-ui)]">
                  <button
                    type="button"
                    onClick={handleReopenAttendance}
                    className="px-3.5 py-2 rounded-[4px] text-xs font-bold bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] hover:bg-[color:var(--paper)] flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    title="Redeschide sesiunea pentru modificări în caz de eroare"
                  >
                    <Unlock size={14} className="text-[color:var(--warn)]" />
                    <span>Redeschide sesiunea</span>
                  </button>
                </div>
              </div>

              {/* Statistics Overview Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-[family-name:var(--font-ui)]">
                <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] p-4 rounded-[6px] shadow-xs flex flex-col justify-between">
                  <div className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] mb-1">Rată de prezență</div>
                  <div className="text-2xl sm:text-3xl font-semibold text-[color:var(--ink)] font-[family-name:var(--font-display)] tabular-nums">
                    {archiveStats.rate}%
                  </div>
                  <div className="w-full bg-[color:var(--paper)] h-1.5 rounded-[4px] mt-2 overflow-hidden">
                    <div className="bg-[color:var(--ok)] h-full transition-all duration-150" style={{ width: `${archiveStats.rate}%` }} />
                  </div>
                </div>

                <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] p-4 rounded-[6px] shadow-xs flex flex-col justify-between bg-[color:var(--paper)]">
                  <div className="text-xs font-bold text-[color:var(--ok)] font-[family-name:var(--font-ui)] mb-1 flex items-center gap-1.5">
                    <UserCheck size={14} /> Prezenți
                  </div>
                  <div className="text-2xl sm:text-3xl font-semibold text-[color:var(--ok)] font-[family-name:var(--font-display)] tabular-nums">
                    {archiveStats.present.length} <span className="text-xs text-[color:var(--ink-soft)] font-normal font-[family-name:var(--font-ui)]">/ {archiveStats.total}</span>
                  </div>
                  <div className="text-[11px] text-[color:var(--ok)] mt-1 font-[family-name:var(--font-ui)] tabular-nums">
                    +{selectedEvent.durationHours || 2}h voluntariat acordate
                  </div>
                </div>

                <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] p-4 rounded-[6px] shadow-xs flex flex-col justify-between bg-[color:var(--paper)]">
                  <div className="text-xs font-bold text-[color:var(--warn)] font-[family-name:var(--font-ui)] mb-1 flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> Învoiți (Motivați)
                  </div>
                  <div className="text-2xl sm:text-3xl font-semibold text-[color:var(--warn)] font-[family-name:var(--font-display)] tabular-nums">
                    {archiveStats.excused.length} <span className="text-xs text-[color:var(--ink-soft)] font-normal font-[family-name:var(--font-ui)]">membri</span>
                  </div>
                  <div className="text-[11px] text-[color:var(--warn)] mt-1 font-[family-name:var(--font-ui)] tabular-nums">
                    Învoiri justificate & validate
                  </div>
                </div>

                <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] p-4 rounded-[6px] shadow-xs flex flex-col justify-between bg-[color:var(--paper)]">
                  <div className="text-xs font-bold text-[color:var(--bad)] font-[family-name:var(--font-ui)] mb-1 flex items-center gap-1.5">
                    <UserX size={14} /> Absenți Nemotivați
                  </div>
                  <div className="text-2xl sm:text-3xl font-semibold text-[color:var(--bad)] font-[family-name:var(--font-display)] tabular-nums">
                    {archiveStats.absent.length} <span className="text-xs text-[color:var(--ink-soft)] font-normal font-[family-name:var(--font-ui)]">membri</span>
                  </div>
                  <div className="text-[11px] text-[color:var(--bad)] mt-1 font-[family-name:var(--font-ui)] tabular-nums">
                    Fără justificare sau cerere respinsă
                  </div>
                </div>
              </div>

              {/* Archive Search and Filter Category Tabs */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-2 font-[family-name:var(--font-ui)]">
                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                  <button
                    type="button"
                    onClick={() => setArchiveFilter('all')}
                    className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                      archiveFilter === 'all'
                        ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                        : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
                    }`}
                  >
                    Toți ({archiveStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveFilter('present')}
                    className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                      archiveFilter === 'present'
                        ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                        : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ok)]'
                    }`}
                  >
                    Prezenți ({archiveStats.present.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveFilter('excused')}
                    className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                      archiveFilter === 'excused'
                        ? 'bg-[color:var(--warn)] text-[color:var(--ink)] shadow-xs font-bold'
                        : 'text-[color:var(--ink-soft)] hover:text-[color:var(--warn)]'
                    }`}
                  >
                    Motivați ({archiveStats.excused.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveFilter('absent')}
                    className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                      archiveFilter === 'absent'
                        ? 'bg-[color:var(--bad)] text-[color:var(--paper-card)] shadow-xs'
                        : 'text-[color:var(--ink-soft)] hover:text-[color:var(--bad)]'
                    }`}
                  >
                    Nemotivați ({archiveStats.absent.length})
                  </button>
                </div>

                {/* Search Bar */}
                <div className="relative w-full sm:w-64 font-[family-name:var(--font-ui)]">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)]" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={e => setArchiveSearch(e.target.value)}
                    placeholder="Caută voluntar..."
                    className="w-full pl-9 pr-3.5 py-1.5 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] text-xs text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                  />
                </div>
              </div>

              {/* Detailed Members Breakdown List with Explanations (Cine a venit, cine nu și DE CE) */}
              <div className="space-y-3 font-[family-name:var(--font-ui)] pb-4">
                {filteredArchiveMembers.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-[color:var(--line)] rounded-[4px] bg-[color:var(--paper)]">
                    <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-medium">Niciun membru nu corespunde filtrelor selectate.</p>
                  </div>
                ) : (
                  filteredArchiveMembers.map(m => {
                    const rsvp = selectedEvent.rsvps?.[m.id] || 'none';
                    const isPresent = rsvp === 'present';
                    const isExcused = rsvp === 'excused';

                    const memberReq = requests.find(r => r.memberId === m.id);

                    return (
                      <div 
                        key={m.id}
                        className={`p-4 rounded-[4px] border transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs ${
                          isPresent 
                            ? 'bg-[color:var(--paper)] border-[color:var(--line)]' 
                            : isExcused 
                            ? 'bg-[color:var(--paper)] border-[color:var(--line)]' 
                            : 'bg-[color:var(--paper)] border-[color:var(--line)]'
                        }`}
                      >
                        {/* Member identity & metadata */}
                        <div className="flex items-start gap-3.5 min-w-0">
                          <img 
                            src={m.avatar || fallbackAvatar(m.name)} 
                            className="w-10 h-10 rounded-[4px] border border-[color:var(--line)] shrink-0 mt-0.5" 
                            alt="" 
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[color:var(--ink)] text-sm sm:text-base font-[family-name:var(--font-ui)]">
                                {m.name}
                              </span>
                              {m.nickname && (
                                <span className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">({m.nickname})</span>
                              )}
                              <span className="px-2 py-0.2 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink-soft)] text-[11px] font-semibold font-[family-name:var(--font-ui)]">
                                {m.committee || 'Voluntar'}
                              </span>
                            </div>

                            {/* Detailed Explanation / Reason Box (DE CE) */}
                            <div className="mt-1.5 text-xs">
                              {isPresent && (
                                <div className="flex items-center gap-1.5 text-[color:var(--ok)] font-medium">
                                  <CheckCircle2 size={13} className="text-[color:var(--ok)] shrink-0" />
                                  <span>Prezent la ședință. A primit <strong>+{selectedEvent.durationHours || 2}h voluntariat</strong>.</span>
                                </div>
                              )}

                              {isExcused && (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 text-[color:var(--warn)] font-medium">
                                    <Info size={13} className="text-[color:var(--warn)] shrink-0" />
                                    <span>
                                      <strong>Motiv Învoire:</strong> {memberReq?.reason || 'Confirmat direct de conducere pe WhatsApp'}
                                    </span>
                                  </div>
                                  {memberReq?.reviewedBy && (
                                    <div className="text-[11px] text-[color:var(--warn)] font-[family-name:var(--font-ui)] tabular-nums pl-5">
                                      Aprobat de: <strong>{memberReq.reviewedBy}</strong> {memberReq.reviewedAt ? `la ${new Date(memberReq.reviewedAt).toLocaleDateString('ro-RO')}` : ''}
                                    </div>
                                  )}
                                </div>
                              )}

                              {!isPresent && !isExcused && (
                                <div className="space-y-1">
                                  {memberReq && memberReq.status === 'rejected' ? (
                                    <>
                                      <div className="flex items-center gap-1.5 text-[color:var(--bad)] font-medium">
                                        <AlertCircle size={13} className="text-[color:var(--bad)] shrink-0" />
                                        <span>
                                          <strong>Cerere Respinsă:</strong> "{memberReq.rejectReason || 'Neconform'}"
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-[color:var(--bad)] font-[family-name:var(--font-ui)] tabular-nums pl-5">
                                        Motiv solicitat inițial de membru: "{memberReq.reason}" • Respins de: <strong>{memberReq.reviewedBy || 'Admin'}</strong>
                                      </div>
                                    </>
                                  ) : (
                                    <div className="flex items-center gap-1.5 text-[color:var(--bad)] font-medium">
                                      <UserX size={13} className="text-[color:var(--bad)] shrink-0" />
                                      <span>Absent nemotivat • Nicio cerere de învoire transmisă.</span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div className="shrink-0 self-end md:self-center font-[family-name:var(--font-ui)]">
                          <span className={`px-3 py-1 rounded-[4px] text-xs font-bold inline-flex items-center gap-1.5 shadow-xs ${
                            isPresent 
                              ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]' 
                              : isExcused 
                              ? 'bg-[color:var(--warn)] text-[color:var(--ink)] font-bold' 
                              : 'bg-[color:var(--bad)] text-[color:var(--paper-card)]'
                          }`}>
                            {isPresent ? <UserCheck size={13} /> : isExcused ? <CheckCircle2 size={13} /> : <UserX size={13} />}
                            {isPresent ? 'Prezent' : isExcused ? 'Motivat' : 'Absent Nemotivat'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </>
      )}

      {/* Rejection Reason Modal */}
      {rejectingReq && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
          <div 
            className="fixed inset-0 bg-[#101D34]/70"
            onClick={() => { setRejectingReq(null); setRejectReason(''); }}
          />
          <div 
            className="relative bg-[color:var(--paper-card)] rounded-[4px] w-full max-w-md max-h-[calc(100dvh-2rem)] sm:max-h-[88vh] overflow-y-auto overscroll-contain shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] border border-[color:var(--line)] font-[family-name:var(--font-ui)] z-10 touch-pan-y"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <div className="p-5 sm:p-6">
              <h3 className="text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)] mb-2">Respinge Cererea</h3>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] mb-4 font-[family-name:var(--font-ui)]">Te rugăm să introduci motivul pentru care cererea de învoire este respinsă.</p>
              
              <form onSubmit={confirmRejectRequest} className="font-[family-name:var(--font-ui)]">
                <textarea
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                  placeholder="Motivul respingerii (Obligatoriu)..."
                  className="w-full bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] p-3 text-sm text-[color:var(--ink)] font-[family-name:var(--font-ui)] focus:outline-none focus:border-[color:var(--rotary-blue)] resize-none h-28 mb-4"
                  required
                />
                
                <div className="flex gap-3 font-[family-name:var(--font-ui)]">
                  <button
                    type="button"
                    onClick={() => { setRejectingReq(null); setRejectReason(''); }}
                    className="flex-1 py-2.5 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                  >
                    Anulează
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 btn-civic-danger text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                  >
                    Confirmă Respingerea
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Finalize Attendance Modal */}
      {showFinalizeModal && selectedEvent && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
          <div 
            className="fixed inset-0 bg-[#101D34]/70"
            onClick={() => setShowFinalizeModal(false)}
          />
          <div 
            className="relative bg-[color:var(--paper-card)] rounded-[4px] w-full max-w-md max-h-[calc(100dvh-2rem)] sm:max-h-[88vh] overflow-y-auto overscroll-contain shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] border border-[color:var(--line)] font-[family-name:var(--font-ui)] z-10 touch-pan-y"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <div className="p-5 sm:p-6">
              <div className="flex items-center gap-3 mb-4">
                <Clock size={22} className="text-[color:var(--warn)]" />
                <div>
                  <h3 className="text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Finalizare Prezență</h3>
                  <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-medium font-[family-name:var(--font-ui)]">{selectedEvent.title}</p>
                </div>
              </div>

              <div className="p-4 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] mb-4 font-[family-name:var(--font-ui)]">
                <div className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-semibold mb-1">Membri marcați PREZENT:</div>
                <div className="text-3xl font-semibold text-[color:var(--ok)] font-[family-name:var(--font-display)] tabular-nums">
                  {sessionStats.present} membri
                </div>
                <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-[color:var(--line)] text-xs">
                  <div>
                    <span className="text-[color:var(--ink-soft)]">Motivați:</span>{' '}
                    <strong className="text-[color:var(--warn)] font-[family-name:var(--font-ui)] tabular-nums">{sessionStats.excused}</strong>
                  </div>
                  <div>
                    <span className="text-[color:var(--ink-soft)]">Absenți nemotivați:</span>{' '}
                    <strong className="text-[color:var(--bad)] font-[family-name:var(--font-ui)] tabular-nums">{sessionStats.unexcused}</strong>
                  </div>
                </div>
                {sessionStats.unspecified > 0 && (
                  <div className="mt-2.5 p-2 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-[11px] text-[color:var(--warn)]">
                    <strong>{sessionStats.unspecified}</strong> membri nespecificați vor fi marcați automat ca <strong>absenți nemotivați</strong>.
                  </div>
                )}
                <div className="text-xs text-[color:var(--ink-soft)] mt-2 font-[family-name:var(--font-ui)]">
                  * Orele de voluntariat se vor adăuga automat în contul fiecărui voluntar prezent, iar sesiunea va fi mutată în Arhivă.
                </div>
              </div>

              <form onSubmit={handleConfirmFinalize} className="font-[family-name:var(--font-ui)]">
                <div className="mb-5">
                  <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Durata Ședinței (Ore de Voluntariat)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="24"
                      value={eventDurationInput}
                      onChange={e => setEventDurationInput(e.target.value)}
                      placeholder="ex: 2.5"
                      className="w-full bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] px-3.5 py-2.5 text-[color:var(--ink)] font-bold focus:outline-none focus:border-[color:var(--rotary-blue)] text-base font-[family-name:var(--font-ui)] tabular-nums"
                      required
                    />
                    <span className="absolute right-3.5 top-2.5 text-xs font-bold text-[color:var(--ink-soft)]">ore</span>
                  </div>
                </div>

                <div className="flex gap-3 font-[family-name:var(--font-ui)]">
                  <button
                    type="button"
                    onClick={() => setShowFinalizeModal(false)}
                    disabled={isFinalizing}
                    className="flex-1 py-2.5 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
                  >
                    Anulează
                  </button>
                  <button
                    type="submit"
                    disabled={isFinalizing}
                    className="flex-1 py-2.5 btn-civic-primary text-xs sm:text-sm font-[family-name:var(--font-ui)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isFinalizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock size={15} />}
                    Finalizează & Arhivează
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Quick WhatsApp Excuse Modal */}
      {showWhatsappModal && selectedEvent && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
          <div 
            className="fixed inset-0 bg-[#101D34]/70"
            onClick={() => setShowWhatsappModal(false)}
          />
          <div 
            className="relative bg-[color:var(--paper-card)] rounded-[4px] w-full max-w-lg shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] border border-[color:var(--line)] flex flex-col h-[85vh] max-h-[620px] font-[family-name:var(--font-ui)] z-10 overflow-hidden"
          >
            <div className="p-4 sm:p-5 bg-[color:var(--paper)] text-[color:var(--ink)] shrink-0 font-[family-name:var(--font-ui)] border-b border-[color:var(--line)]">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <MessageSquare size={20} className="text-[color:var(--ok)] shrink-0" />
                  <div>
                    <h3 className="text-lg font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">Motivare rapidă pe WhatsApp</h3>
                    <p className="text-xs text-[color:var(--ink-soft)] font-medium">{selectedEvent.title}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowWhatsappModal(false)}
                  className="w-10 h-10 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper-card)] hover:bg-[color:var(--line)] text-[color:var(--ink)] flex items-center justify-center text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                Alege un voluntar ca să-i motivezi absența direct, pe baza confirmării de pe WhatsApp.
              </p>
            </div>

            <div className="p-4 sm:p-5 flex-1 min-h-0 flex flex-col overflow-hidden font-[family-name:var(--font-ui)] bg-[color:var(--paper-card)]">
              <div className="relative mb-3.5 shrink-0">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--ink-soft)]" />
                <input
                  type="text"
                  value={whatsappSearchTerm}
                  onChange={e => setWhatsappSearchTerm(e.target.value)}
                  placeholder="Caută voluntar după nume..."
                  className="w-full pl-9 pr-3.5 py-2 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                />
              </div>

              <div 
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 space-y-2 font-[family-name:var(--font-ui)] touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                {members
                  .filter(m => !isSystemAccount(m) && m.role !== 'admin')
                  .filter(m => {
                    const qWa = normalizeDiacritics(whatsappSearchTerm);
                    return !qWa || normalizeDiacritics(m.name).includes(qWa);
                  })
                  .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ro', { sensitivity: 'base' }))
                  .map(m => {
                    const currentStatus = selectedEvent.rsvps?.[m.id];
                    const isExcused = currentStatus === 'excused';
                    return (
                      <div
                        key={m.id}
                        className="p-3 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[color:var(--ink)] truncate font-[family-name:var(--font-ui)]">
                            {m.name}
                          </div>
                          <div className="text-xs text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums mt-0.5">
                            {m.committee || 'Membru'} • {isExcused ? <span className="text-[color:var(--warn)] font-bold">Motivat</span> : 'Nemotivat'}
                          </div>
                        </div>

                        {isExcused ? (
                          <button
                            disabled={isExcusingWhatsapp}
                            onClick={() => handleRevertRequestForMember(m.id)}
                            title="Anulează motivarea pentru acest voluntar"
                            className="px-3 py-1.5 rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] transition-all flex items-center gap-1.5 bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--warn)] border border-[color:var(--line)] cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <RotateCcw size={13} />
                            Anulează Motivarea
                          </button>
                        ) : (
                          <button
                            disabled={isExcusingWhatsapp}
                            onClick={() => handleQuickWhatsappExcuse(m.id)}
                            className="px-3 py-1.5 rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] transition-all flex items-center gap-1.5 shadow-xs bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <MessageSquare size={13} />
                            Motivează (WhatsApp)
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="p-3.5 sm:p-4 bg-[color:var(--paper)] border-t border-[color:var(--line)] flex justify-end shrink-0">
              <button
                onClick={() => setShowWhatsappModal(false)}
                className="px-4 py-2 btn-civic-secondary text-xs sm:text-sm font-[family-name:var(--font-ui)] cursor-pointer"
              >
                Închide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
