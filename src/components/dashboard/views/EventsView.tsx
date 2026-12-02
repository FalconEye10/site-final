import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Clock, MapPin, Plus, Edit2, Trash2, X, Lock, Calendar, UserCheck
} from 'lucide-react';
import { EventData, fetchEvents, saveEvent, deleteEvent, saveAbsenceRequest, updateMemberFields } from '../../../utils/supabaseService';
import { 
  getRomaniaTodayString, 
  getRomaniaTimeNow, 
  formatRomaniaDate, 
  formatRomaniaMonthYear, 
  getRomaniaDateTimeMs, 
  getRomaniaDateParts 
} from '../../../utils/romaniaTime';
import { toast } from '../../ui/Toast';
import { triggerEventPushNotification, triggerEventUpdatePushNotification, triggerAdminAbsenceRequestNotification } from '../../../utils/pushNotifications';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import { normalizeDiacritics } from '../../../utils/text';
import { fallbackAvatar } from '../../../utils/avatar';

const easeOut: [number, number, number, number] = [0.23, 1, 0.32, 1];

interface EventsViewProps {
  isAdmin: boolean;
  members?: any[];
  currentUserId?: string;
  currentUserObj?: any;
  onUpdateMember?: (updatedMember: any) => void;
  onNavigateToAttendance?: (eventId: string) => void;
}

export function EventsView({ isAdmin, members = [], currentUserId, onUpdateMember, onNavigateToAttendance }: EventsViewProps) {
  const [events, setEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeViewTab, setActiveViewTab] = useState<'upcoming' | 'history'>('upcoming');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventData | null>(null);

  // Absence Requests
  const [requestingAbsenceFor, setRequestingAbsenceFor] = useState<EventData | null>(null);
  
  useBodyScrollLock(isModalOpen || !!requestingAbsenceFor);
  const [absenceReason, setAbsenceReason] = useState('');

  // Form states with strict Romania Time defaults
  const initialRomTime = getRomaniaTimeNow();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => getRomaniaTodayString());
  const [hour, setHour] = useState(() => initialRomTime.nextHour);
  const [minute, setMinute] = useState('00');
  // Proiecte: fereastra de timp planificată (de la - până la)
  const [endDate, setEndDate] = useState(() => getRomaniaTodayString());
  const [endHour, setEndHour] = useState(() => initialRomTime.nextEndHour);
  const [endMinute, setEndMinute] = useState('00');
  const [location, setLocation] = useState('');
  const [type, setType] = useState<'meeting' | 'project' | 'social' | 'other'>('meeting');
  const [description, setDescription] = useState('');

  // Working Committees editing state
  const [formCommittees, setFormCommittees] = useState<{
    id: string;
    name: string;
    description: string;
    coordinatorId: string | null;
    members: string[];
    hours: number;
  }[]>([]);

  // State for member searching in each committee card
  const [memberSearchQueries, setMemberSearchQueries] = useState<Record<string, string>>({});

  /** Durata planificată a proiectului (de la - până la), în ore. Respectă fusul orar al României. */
  const computePlannedDurationHours = () => {
    const start = getRomaniaDateTimeMs(date, `${hour}:${minute}`);
    const end = getRomaniaDateTimeMs(endDate, `${endHour}:${endMinute}`);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
    return Math.round(((end - start) / (1000 * 60 * 60)) * 10) / 10;
  };

  const handleAddCommittee = () => {
    const newId = `com_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    setFormCommittees(prev => [...prev, {
      id: newId,
      name: '',
      description: '',
      coordinatorId: null,
      members: [],
      hours: computePlannedDurationHours()
    }]);
  };

  const handleRemoveCommittee = (id: string) => {
    setFormCommittees(prev => prev.filter(c => c.id !== id));
  };

  const handleUpdateCommitteeField = (id: string, field: string, value: any) => {
    setFormCommittees(prev => prev.map(c => {
      if (c.id === id) {
        const updated = { ...c, [field]: value };
        if (field === 'members') {
          if (c.coordinatorId && !value.includes(c.coordinatorId)) {
            updated.coordinatorId = null;
          }
        }
        return updated;
      }
      return c;
    }));
  };

  // Shifts editing state
  const [isShiftBased, setIsShiftBased] = useState(false);
  const [formShifts, setFormShifts] = useState<{
    id: string;
    name: string;
    date: string;
    startTime: string;
    endTime: string;
    hours: number;
    maxVolunteers: number;
    assignedMembers: string[];
  }[]>([]);

  // State for member searching in each shift card
  const [shiftSearchQueries, setShiftSearchQueries] = useState<Record<string, string>>({});

  const handleAddShift = () => {
    const newId = `shift_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const shiftCount = formShifts.length + 1;
    setFormShifts(prev => [...prev, {
      id: newId,
      name: `Tura ${shiftCount}`,
      date: date || getRomaniaTodayString(),
      startTime: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`,
      endTime: `${endHour.padStart(2, '0')}:${endMinute.padStart(2, '0')}`,
      hours: computePlannedDurationHours(),
      maxVolunteers: 6,
      assignedMembers: []
    }]);
  };

  const handleRemoveShift = (shiftId: string) => {
    setFormShifts(prev => prev.filter(s => s.id !== shiftId));
  };

  const handleUpdateShiftField = (shiftId: string, field: string, value: any) => {
    setFormShifts(prev => prev.map(s => {
      if (s.id === shiftId) {
        const updated = { ...s, [field]: value };
        if (field === 'startTime' || field === 'endTime') {
          const st = field === 'startTime' ? value : s.startTime;
          const et = field === 'endTime' ? value : s.endTime;
          const [sh, sm] = (st || '10:00').split(':').map(Number);
          const [eh, em] = (et || '14:00').split(':').map(Number);
          const duration = Math.max(0.5, ((eh * 60 + em) - (sh * 60 + sm)) / 60);
          updated.hours = Math.round(duration * 10) / 10;
        }
        return updated;
      }
      return s;
    }));
  };

  const handleToggleShiftMember = (shiftId: string, memberId: string) => {
    setFormShifts(prev => prev.map(s => {
      if (s.id === shiftId) {
        const exists = s.assignedMembers.includes(memberId);
        const assignedMembers = exists
          ? s.assignedMembers.filter(id => id !== memberId)
          : [...s.assignedMembers, memberId];
        return { ...s, assignedMembers };
      }
      return s;
    }));
  };

  const handleVolunteerShiftSignUp = async (event: EventData, shiftId: string) => {
    if (!currentUserId) {
      toast.error('Trebuie să fii conectat pentru a te înscrie pe tură.');
      return;
    }
    const shifts = event.shifts || [];
    const targetShift = shifts.find(s => s.id === shiftId);
    if (!targetShift) return;

    const isAlreadyAssigned = targetShift.assignedMembers.includes(currentUserId);

    if (!isAlreadyAssigned && targetShift.assignedMembers.length >= targetShift.maxVolunteers) {
      toast.error('Această tură a atins capacitatea maximă de voluntari.');
      return;
    }

    const updatedShifts = shifts.map(s => {
      if (s.id === shiftId) {
        return {
          ...s,
          assignedMembers: isAlreadyAssigned
            ? s.assignedMembers.filter(id => id !== currentUserId)
            : [...s.assignedMembers, currentUserId]
        };
      }
      return s;
    });

    const updatedEvent: EventData = {
      ...event,
      shifts: updatedShifts
    };

    try {
      await saveEvent(updatedEvent);
      setEvents(prev => prev.map(e => e.id === event.id ? updatedEvent : e));
      toast.success(isAlreadyAssigned ? 'Te-ai retras de pe această tură.' : 'Te-ai înscris cu succes pe această tură!');
    } catch (err) {
      console.error(err);
      toast.error('Eroare la actualizarea turei.');
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const data = await fetchEvents();
      setEvents(data);
    } catch (err) {
      toast.error('Eroare la încărcarea evenimentelor.');
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    const today = new Date();
    const localDateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const nextHour = (today.getHours() + 1) % 24;
    const nextEndHour = (nextHour + 2) % 24;
    const defaultHourStr = String(nextHour).padStart(2, '0');
    const defaultEndHourStr = String(nextEndHour).padStart(2, '0');

    setEditingEvent(null);
    setTitle('');
    setDate(localDateStr);
    setHour(defaultHourStr);
    setMinute('00');
    setEndDate(localDateStr);
    setEndHour(defaultEndHourStr);
    setEndMinute('00');
    setLocation('');
    setType('meeting');
    setDescription('');
    setIsShiftBased(false);
    setFormShifts([]);
    setFormCommittees([]);
    setMemberSearchQueries({});
    setShiftSearchQueries({});
    setIsModalOpen(true);
  };

  const openEditModal = (e: EventData) => {
    setEditingEvent(e);
    setTitle(e.title);
    setDate(e.date);
    const [h, m] = (e.time || '18:00').split(':');
    setHour(h || '18');
    setMinute(m || '00');
    setEndDate(e.endDate || e.date);
    const [eh, em] = (e.endTime || e.time || '20:00').split(':');
    setEndHour(eh || '20');
    setEndMinute(em || '00');
    setLocation(e.location || '');
    setType(e.type);
    setDescription(e.description || '');
    setIsShiftBased(e.isShiftBased || false);
    setFormShifts(e.shifts || []);
    if (e.committees) {
      const list = Object.entries(e.committees)
        .filter(([id]) => id !== '__shiftsMeta')
        .map(([id, data]) => ({
          id,
          name: data.name,
          description: data.description,
          coordinatorId: data.coordinatorId || null,
          members: data.members || [],
          hours: data.hours ?? 1
        }));
      setFormCommittees(list);
    } else {
      setFormCommittees([]);
    }
    setMemberSearchQueries({});
    setShiftSearchQueries({});
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Ești sigur că vrei să ștergi acest eveniment?')) {
      try {
        const res = await deleteEvent(id);
        if (res && res.error) {
          toast.error('Eroare la ștergerea evenimentului.');
          return;
        }
        toast.success('Evenimentul a fost șters.');
        loadEvents();
      } catch (err) {
        toast.error('Eroare la ștergerea evenimentului.');
      }
    }
  };

  const handleFinalize = async (event: EventData) => {
    if (event.attendanceClosed) {
      toast.info('Prezența pentru acest eveniment a fost deja finalizată.');
      return;
    }

    if (event.type === 'meeting') {
      // Meetings: duration is time elapsed since the scheduled start in Romania time (capped safely)
      const eventStart = getRomaniaDateTimeMs(event.date, event.time);
      const rawElapsedHours = Number.isFinite(eventStart) ? (Date.now() - eventStart) / (1000 * 60 * 60) : 0;
      const durationHours = (rawElapsedHours > 0 && rawElapsedHours <= 4)
        ? Math.max(1.0, Math.min(4.0, Math.round(rawElapsedHours * 10) / 10))
        : (event.durationHours && event.durationHours > 0 ? event.durationHours : 1.5);

      if (!window.confirm(`Ești sigur că vrei să finalizezi prezența pentru "${event.title}"? Durata calculată: ${durationHours} ore. Această acțiune va adăuga orele de voluntariat membrilor și este permanentă.`)) {
        return;
      }

      try {
        const affectedMembers = members.filter(member => member.role !== 'admin' && (event.rsvps?.[member.id] || 'none') === 'present');

        const updates: Array<{ id: string; payload: any; memberObj: any }> = [];
        for (const member of affectedMembers) {
          const currentStats = member.stats || {};
          const newHours = Math.max(0, (Number(currentStats.hours ?? member.hours) || 0) + durationHours);
          const updatedStats = {
            ...currentStats,
            hours: newHours,
          };

          const payload = {
            hours: newHours,
            stats: updatedStats
          };

          updates.push({
            id: member.id,
            payload,
            memberObj: { ...member, ...payload }
          });
        }

        const BATCH_SIZE = 10;
        for (let i = 0; i < updates.length; i += BATCH_SIZE) {
          const chunk = updates.slice(i, i + BATCH_SIZE);
          await Promise.all(chunk.map(u => updateMemberFields(u.id, u.payload)));
        }

        if (onUpdateMember) {
          updates.forEach(u => onUpdateMember(u.memberObj));
        }

        await saveEvent({ ...event, attendanceClosed: true, durationHours });
        toast.success('Prezența a fost finalizată.');
        loadEvents();
      } catch (err) {
        console.error(err);
        toast.error('Eroare la finalizarea prezenței.');
      }
      return;
    }

    if (event.type === 'project') {
      // Projects: each department (committee) has its own hours — a member's
      // credit is the sum of the hours of every committee they belong to,
      // not one uniform duration for the whole project.
      const committees = event.committees
        ? Object.entries(event.committees)
            .filter(([id, c]) => id !== '__shiftsMeta' && c && typeof c === 'object')
            .map(([, c]) => c)
        : [];
      const fallbackStartMs = getRomaniaDateTimeMs(event.date, event.time);
      const fallbackEndMs = event.endDate && event.endTime ? getRomaniaDateTimeMs(event.endDate, event.endTime) : NaN;
      const fallbackHours = Number.isFinite(fallbackStartMs) && Number.isFinite(fallbackEndMs) && fallbackEndMs > fallbackStartMs
        ? Math.max(1, Math.round(((fallbackEndMs - fallbackStartMs) / (1000 * 60 * 60)) * 10) / 10)
        : 1;

      // A member can sit in more than one committee — collect one credit line
      // per committee membership so the audit trail names the department.
      const creditsByMember = new Map<string, { committeeName: string; hours: number }[]>();
      committees.forEach(com => {
        const hours = Number.isFinite(com.hours) && (com.hours as number) > 0 ? (com.hours as number) : fallbackHours;
        (com.members || []).forEach(id => {
          const list = creditsByMember.get(id) || [];
          list.push({ committeeName: com.name || 'Departament', hours });
          creditsByMember.set(id, list);
        });
      });

      // Fallback: If no committee allocations exist, check attendance catalog rsvps
      if (creditsByMember.size === 0 && event.rsvps) {
        Object.entries(event.rsvps).forEach(([memberId, status]) => {
          if (status === 'present') {
            creditsByMember.set(memberId, [{ committeeName: 'Activitate Generală', hours: fallbackHours }]);
          }
        });
      }

      if (creditsByMember.size === 0) {
        if (onNavigateToAttendance) {
          toast.info('Nu există voluntari marcați ca prezenți sau alocați pe departamente. Te redirecționăm la Catalogul de Prezențe...');
          onNavigateToAttendance(event.id);
        } else {
          toast.error('Nu există voluntari marcați ca prezenți. Deschide secțiunea Prezență pentru a marca voluntarii.');
        }
        return;
      }

      const summary = committees.length > 0
        ? committees.map(com => `${com.name}: ${com.hours ?? fallbackHours}h`).join(' · ')
        : `Activitate Generală — ${fallbackHours}h / voluntar prezent`;

      if (!window.confirm(`Ești sigur că vrei să finalizezi activitatea pentru "${event.title}"?\n${summary}\nAceastă acțiune va adăuga orele de voluntariat membrilor și este permanentă.`)) {
        return;
      }

      try {
        const affectedMembers = members.filter(member => member.role !== 'admin' && creditsByMember.has(member.id));

        const updates: Array<{ id: string; payload: any; memberObj: any }> = [];
        for (const member of affectedMembers) {
          const credits = creditsByMember.get(member.id) || [];
          const totalHours = credits.reduce((sum, c) => sum + c.hours, 0);

          const currentStats = member.stats || {};
          const newHours = Math.max(0, (Number(currentStats.hours ?? member.hours) || 0) + totalHours);
          const updatedStats = {
            ...currentStats,
            hours: newHours,
            projects: (Number(currentStats.projects) || 0) + 1
          };

          const payload = {
            hours: newHours,
            stats: updatedStats
          };

          updates.push({
            id: member.id,
            payload,
            memberObj: { ...member, ...payload }
          });
        }

        const BATCH_SIZE = 10;
        for (let i = 0; i < updates.length; i += BATCH_SIZE) {
          const chunk = updates.slice(i, i + BATCH_SIZE);
          await Promise.all(chunk.map(u => updateMemberFields(u.id, u.payload)));
        }

        if (onUpdateMember) {
          updates.forEach(u => onUpdateMember(u.memberObj));
        }

        await saveEvent({ ...event, attendanceClosed: true, durationHours: fallbackHours });
        toast.success('Prezența și activitatea au fost finalizate.');
        loadEvents();
      } catch (err) {
        console.error(err);
        toast.error('Eroare la finalizarea prezenței/activității.');
      }
    }
  };

  const handleAbsenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestingAbsenceFor || !currentUserId || !absenceReason.trim()) return;

    try {
      const memberObj = members.find(m => m.id === currentUserId);
      const memberName = memberObj?.name || 'Un voluntar';
      await saveAbsenceRequest({
        id: `abs_${Date.now()}`,
        eventId: requestingAbsenceFor.id,
        memberId: currentUserId,
        memberName: memberName,
        reason: absenceReason.trim(),
        status: 'pending',
        timestamp: new Date().toISOString()
      });
      triggerAdminAbsenceRequestNotification(memberName, absenceReason.trim());
      toast.success('Cererea de învoire a fost trimisă.');
      setRequestingAbsenceFor(null);
      setAbsenceReason('');
    } catch (err) {
      toast.error('Eroare la trimiterea cererii.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Titlul evenimentului este obligatoriu.');
      return;
    }

    if (!date) {
      toast.error('Data evenimentului este obligatorie.');
      return;
    }

    const [yr, mo, dy] = date.split('-').map(Number);
    const hr = parseInt(hour, 10);
    const min = parseInt(minute, 10);
    const selectedDateTime = new Date(yr, mo - 1, dy, hr, min).getTime();

    const hasEmptyName = formCommittees.some(c => !c.name.trim());
    if (hasEmptyName) {
      toast.error('Numele fiecărui comitet este obligatoriu.');
      return;
    }

    if (type === 'project') {
      const startMs = selectedDateTime;
      const endMs = new Date(`${endDate}T${endHour.padStart(2, '0')}:${endMinute.padStart(2, '0')}`).getTime();
      if (!endDate || !Number.isFinite(endMs) || endMs <= startMs) {
        toast.error('Ora de final trebuie să fie după ora de început a proiectului.');
        return;
      }
      const hasInvalidHours = formCommittees.some(c => !Number.isFinite(c.hours) || c.hours <= 0);
      if (hasInvalidHours) {
        toast.error('Fiecare departament trebuie să aibă un număr de ore mai mare decât 0.');
        return;
      }
    }

    if (isShiftBased) {
      if (formShifts.length === 0) {
        toast.error('Adaugă cel puțin o tură pentru evenimentul pe ture.');
        return;
      }
      const hasEmptyShiftName = formShifts.some(s => !s.name.trim());
      if (hasEmptyShiftName) {
        toast.error('Numele fiecărei ture este obligatoriu.');
        return;
      }
    }

    const committeesRecord: Record<string, {
      name: string;
      description: string;
      coordinatorId: string | null;
      members: string[];
      hours: number;
    }> = {};

    formCommittees.forEach(c => {
      committeesRecord[c.id] = {
        name: c.name.trim(),
        description: c.description.trim(),
        coordinatorId: c.coordinatorId || null,
        members: c.members,
        hours: Number.isFinite(c.hours) && c.hours > 0 ? c.hours : 1
      };
    });

    const newEvent: EventData = {
      id: editingEvent ? editingEvent.id : `evt_${Date.now()}`,
      title: title.trim(),
      date,
      time: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`,
      ...(type === 'project' ? {
        endDate,
        endTime: `${endHour.padStart(2, '0')}:${endMinute.padStart(2, '0')}`,
      } : {}),
      location: location.trim(),
      type,
      description: description.trim(),
      rsvps: editingEvent ? editingEvent.rsvps : {},
      isShiftBased,
      shifts: isShiftBased ? formShifts : [],
      committees: committeesRecord
    };

    try {
      await saveEvent(newEvent);
      if (!editingEvent) {
        triggerEventPushNotification(newEvent);
      } else {
        triggerEventUpdatePushNotification(newEvent);
      }
      toast.success(editingEvent ? 'Eveniment actualizat.' : 'Eveniment creat.');
      setIsModalOpen(false);
      loadEvents();
    } catch (err) {
      toast.error('Eroare la salvarea evenimentului.');
    }
  };

  // Calculate the current month and the next 2 months in Romania Time
  const romNowParts = getRomaniaDateParts();
  const monthsToShow: string[] = [];
  for (let i = 0; i < 3; i++) {
    const tempDate = new Date(Date.UTC(romNowParts.year, romNowParts.month - 1 + i, 1, 12, 0, 0));
    const monthYear = formatRomaniaMonthYear(tempDate);
    monthsToShow.push(monthYear);
  }

  // Pre-populate groupedEvents with the 3 months in order if upcoming
  const groupedEvents: Record<string, EventData[]> = {};
  if (activeViewTab === 'upcoming') {
    monthsToShow.forEach(m => {
      groupedEvents[m] = [];
    });
  }

  const filteredEventsForTab = activeViewTab === 'upcoming'
    ? events.filter(e => !e.attendanceClosed)
    : events.filter(e => e.attendanceClosed);

  const sortedEventsForTab = [...filteredEventsForTab].sort((a, b) => {
    const tA = getRomaniaDateTimeMs(a.date, a.time);
    const tB = getRomaniaDateTimeMs(b.date, b.time);
    return activeViewTab === 'upcoming' ? tA - tB : tB - tA;
  });

  sortedEventsForTab.forEach(ev => {
    const monthYear = formatRomaniaMonthYear(ev.date);
    if (!groupedEvents[monthYear]) {
      groupedEvents[monthYear] = [];
    }
    groupedEvents[monthYear].push(ev);
  });

  // Calculate Next Event based on Romania Time
  const nowMs = Date.now();
  const futureEvents = events.filter(e => !e.attendanceClosed && getRomaniaDateTimeMs(e.date, e.time) >= nowMs);
  const nextEvent = futureEvents.length > 0 ? futureEvents[0] : null;

  let nextEventDaysRemaining = 0;
  if (nextEvent) {
    const eventMidnightMs = getRomaniaDateTimeMs(nextEvent.date, '00:00');
    const todayMidnightMs = getRomaniaDateTimeMs(getRomaniaTodayString(), '00:00');
    const msInDay = 86400000;
    nextEventDaysRemaining = Math.max(0, Math.round((eventMidnightMs - todayMidnightMs) / msInDay));
  }

  const getTypeColor = (t: string) => {
    switch (t) {
      case 'meeting': return 'text-[color:var(--warn)]';
      case 'project': return 'text-[color:var(--rotary-blue)]';
      case 'social': return 'text-[color:var(--bad)]';
      default: return 'text-[color:var(--ink-soft)]';
    }
  };
  
  const getTypeText = (t: string) => {
    switch (t) {
      case 'meeting': return 'Întâlnire';
      case 'project': return 'Proiect';
      case 'social': return 'Eveniment';
      default: return 'Altele';
    }
  };

  return (
    <div className="space-y-6 relative font-[family-name:var(--font-ui)]">
      {/* Action Bar & Next Action Widget */}
      <div className="flex flex-col lg:flex-row gap-5 items-stretch font-[family-name:var(--font-ui)]">
        
        {/* Next Action Widget */}
        <div className="flex-1 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-5 sm:p-6 shadow-xs relative overflow-hidden flex flex-col justify-between font-[family-name:var(--font-ui)]">
          <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-[color:var(--line)] font-[family-name:var(--font-ui)]">
            <h3 className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] flex items-center gap-2">
              <Clock size={16} className="text-[color:var(--rotary-blue)]" /> Următorul eveniment
            </h3>
            {nextEvent && (
              <span className={`px-2.5 py-1 rounded-[4px] text-xs font-bold border border-[color:var(--line)] ${getTypeColor(nextEvent.type)} font-[family-name:var(--font-ui)]`}>
                {getTypeText(nextEvent.type)}
              </span>
            )}
          </div>
          
          <div>
            {nextEvent ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="text-center sm:text-left bg-[color:var(--paper)] p-4 rounded-[4px] border border-[color:var(--line)] min-w-[110px] shrink-0">
                  <div className="text-4xl sm:text-5xl font-semibold tracking-tight text-[color:var(--ink)] leading-none mb-1 font-[family-name:var(--font-display)] tabular-nums">
                    {nextEventDaysRemaining}
                  </div>
                  <div className="text-xs font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]">zile rămase</div>
                </div>
                
                <div className="space-y-1.5 flex-1 font-[family-name:var(--font-ui)]">
                  <h4 className="text-lg sm:text-xl font-bold font-[family-name:var(--font-ui)] text-[color:var(--ink)] leading-snug">{nextEvent.title}</h4>
                  <div className="text-xs sm:text-sm font-medium text-[color:var(--ink-soft)] flex flex-wrap items-center gap-x-3.5 gap-y-1">
                    <span className="flex items-center gap-1.5"><Calendar size={14} className="text-[color:var(--ink-soft)] shrink-0" /> {formatRomaniaDate(nextEvent.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <span className="flex items-center gap-1.5"><Clock size={14} className="text-[color:var(--ink-soft)] shrink-0" /> {nextEvent.time}</span>
                    {nextEvent.location && <span className="flex items-center gap-1.5"><MapPin size={14} className="text-[color:var(--ink-soft)] shrink-0" /> {nextEvent.location}</span>}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-[color:var(--ink-soft)] font-medium py-3 text-center text-sm">Niciun eveniment programat.</div>
            )}
          </div>
        </div>

        {/* Action Button */}
        {isAdmin && (
          <div className="flex items-center shrink-0">
            <button 
              onClick={openAddModal}
              className="btn-civic-primary px-3.5 py-2 text-xs font-bold font-[family-name:var(--font-ui)] flex items-center gap-1.5 w-full lg:w-auto justify-center shadow-xs cursor-pointer"
            >
              <Plus size={15} /> Eveniment nou
            </button>
          </div>
        )}
      </div>

      {/* View Tabs */}
      <div className="flex gap-2 border-b border-[color:var(--line)] pb-2 font-[family-name:var(--font-ui)]">
        <button 
          type="button"
          onClick={() => setActiveViewTab('upcoming')}
          className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer shadow-xs ${
            activeViewTab === 'upcoming' 
              ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] border border-[color:var(--ink)]' 
              : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
          }`}
        >
          Evenimente Planificate
        </button>
        <button 
          type="button"
          onClick={() => setActiveViewTab('history')}
          className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer shadow-xs ${
            activeViewTab === 'history' 
              ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] border border-[color:var(--ink)]' 
              : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)] hover:bg-[color:var(--paper)]'
          }`}
        >
          Istoric / Arhivă
        </button>
      </div>

      {/* Events List Grouped by Month */}
      {loading ? (
        <div className="flex justify-center p-12">
          <div className="w-8 h-8 border-3 border-[color:var(--rotary-blue)] border-t-transparent rounded-[4px] animate-spin"></div>
        </div>
      ) : events.length === 0 ? (
        <div className="text-center p-10 bg-[color:var(--paper-card)] rounded-[4px] border border-[color:var(--line)] shadow-xs text-[color:var(--ink-soft)] font-medium text-sm font-[family-name:var(--font-ui)]">
          Niciun eveniment înregistrat în această secțiune.
        </div>
      ) : (
        <div className="space-y-8 font-[family-name:var(--font-ui)]">
          {Object.entries(groupedEvents).map(([monthYear, monthEvents]) => (
            <div key={monthYear} className="space-y-4">
              <div className="flex items-center gap-3 font-[family-name:var(--font-ui)]">
                <span className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] bg-[color:var(--paper)] px-3.5 py-1.5 rounded-[4px] border border-[color:var(--line)] flex items-center gap-1.5">
                  <Calendar size={14} className="text-[color:var(--ink-soft)] shrink-0" />
                  <span>{monthYear}</span>
                </span>
                <div className="flex-1 h-px bg-[color:var(--line)] border-[color:var(--ink)]" />
              </div>
              
              <div className="space-y-4">
                {monthEvents.length === 0 ? (
                  <div className="bg-[color:var(--paper-card)] rounded-[6px] border border-dashed border-[color:var(--line)] p-5 text-[color:var(--ink-soft)] text-center font-medium text-sm font-[family-name:var(--font-ui)]">
                    Nu sunt evenimente planificate în această lună.
                  </div>
                ) : (
                  monthEvents.map((event) => {
                    return (
                      <div 
                        key={event.id}
                        className="bg-[color:var(--paper-card)] rounded-[6px] border border-[color:var(--line)] p-5 sm:p-6 shadow-xs transition-colors space-y-4 font-[family-name:var(--font-ui)]"
                      >
                        {/* Event Header Row */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[color:var(--line)]">
                          <div className="flex items-start gap-3.5">
                            {/* Date Badge Box */}
                            <div className="bg-[color:var(--paper)] border border-[color:var(--line)] p-3 rounded-[4px] text-center min-w-[85px] shrink-0 font-[family-name:var(--font-ui)]">
                              <div className="text-xs font-bold text-[color:var(--ink-soft)] mb-0.5">
                                {formatRomaniaDate(event.date, { weekday: 'short' })}
                              </div>
                              <div className="text-2xl sm:text-3xl font-semibold text-[color:var(--ink)] leading-none font-[family-name:var(--font-display)] tabular-nums">
                                {getRomaniaDateParts(event.date).day}
                              </div>
                              <div className="text-xs font-bold text-[color:var(--rotary-blue)] mt-1 font-[family-name:var(--font-ui)] tabular-nums">
                                {event.time}
                              </div>
                            </div>

                            {/* Title & Metadata */}
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 font-[family-name:var(--font-ui)]">
                                <span className={`px-2.5 py-0.5 rounded-[4px] text-xs font-bold border border-[color:var(--line)] ${getTypeColor(event.type)}`}>
                                  {getTypeText(event.type)}
                                </span>
                                {event.isShiftBased && (
                                  <span className="px-2.5 py-0.5 rounded-[4px] text-xs font-bold bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)] font-[family-name:var(--font-ui)] tabular-nums">
                                    Pe Ture ({event.shifts?.length || 0})
                                  </span>
                                )}
                              </div>
                              <h4 className="text-base sm:text-lg font-bold font-[family-name:var(--font-ui)] text-[color:var(--ink)]">{event.title}</h4>
                              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs sm:text-sm font-medium text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                                {event.location && <span className="flex items-center gap-1"><MapPin size={14} className="text-[color:var(--ink-soft)]" /> {event.location}</span>}
                                {event.type === 'project' && event.endDate && event.endTime && (
                                  <span className="flex items-center gap-1 font-[family-name:var(--font-ui)] tabular-nums">
                                    <Clock size={14} className="text-[color:var(--ink-soft)]" /> Până la {formatRomaniaDate(event.endDate, { day: '2-digit', month: 'short' })}, {event.endTime}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Action Controls */}
                          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 font-[family-name:var(--font-ui)]">
                            {isAdmin && (
                              <>
                                {event.attendanceClosed ? (
                                  <span className="px-3 py-1.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink-soft)] border border-[color:var(--line)] text-xs font-bold flex items-center gap-1.5">
                                    <Lock size={14} /> Sesiune Închisă
                                  </span>
                                ) : (
                                  <>
                                    <button 
                                      onClick={() => onNavigateToAttendance ? onNavigateToAttendance(event.id) : null}
                                      className="px-3.5 py-1.5 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--rotary-blue)] font-bold text-xs transition-colors border border-[color:var(--line)] flex items-center gap-1.5 shadow-xs cursor-pointer"
                                      title="Catalog Prezență"
                                    >
                                      <UserCheck size={14} /> Prezență
                                    </button>
                                    <button 
                                      onClick={() => handleFinalize(event)}
                                      className="px-3.5 py-1.5 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--bad)] font-bold text-xs transition-colors border border-[color:var(--line)] flex items-center gap-1.5 shadow-xs cursor-pointer"
                                      title="Finalizează prezența"
                                    >
                                      <Lock size={14} /> Finalizează
                                    </button>
                                  </>
                                )}
                                <button 
                                  onClick={() => openEditModal(event)}
                                  className="p-2 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--ink)] transition-colors cursor-pointer"
                                  title="Editează"
                                >
                                  <Edit2 size={15} />
                                </button>
                                <button 
                                  onClick={() => handleDelete(event.id)}
                                  className="p-2 rounded-[4px] bg-[color:var(--paper)] hover:opacity-90 text-[color:var(--bad)] transition-colors cursor-pointer"
                                  title="Șterge"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </>
                            )}

                            {!isAdmin && event.type === 'meeting' && !event.attendanceClosed && currentUserId && new Date(`${event.date}T${event.time}`).getTime() > Date.now() && (
                              <button
                                onClick={() => setRequestingAbsenceFor(event)}
                                className="px-3.5 py-1.5 rounded-[4px] bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--warn)] font-bold text-xs border border-[color:var(--line)] shadow-xs transition-colors cursor-pointer"
                              >
                                Cere Învoire
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Event Description if any */}
                        {event.description && (
                          <p className="text-xs sm:text-sm text-[color:var(--ink)] leading-relaxed font-[family-name:var(--font-ui)] whitespace-pre-line bg-[color:var(--paper)] p-3.5 rounded-[4px] border border-[color:var(--line)]">
                            {event.description}
                          </p>
                        )}

                        {/* Shifts Section for Multi-Shift Projects/Events */}
                        {event.isShiftBased && event.shifts && event.shifts.length > 0 && (
                          <div className="bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] p-4 sm:p-5 space-y-3.5 font-[family-name:var(--font-ui)]">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pb-2.5 border-b border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                              <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-[4px] bg-[color:var(--rotary-blue)]" />
                                <h5 className="text-xs sm:text-sm font-bold text-[color:var(--rotary-blue)]">
                                  Ture de Voluntariat ({event.shifts.length} Ture Configurate)
                                </h5>
                              </div>
                              <span className="text-xs font-medium text-[color:var(--rotary-blue)]">
                                Înscrie-te la tura în care ești disponibil
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 font-[family-name:var(--font-ui)]">
                              {event.shifts.map((shift) => {
                                const isAssigned = currentUserId && shift.assignedMembers?.includes(currentUserId);
                                const enrolledCount = shift.assignedMembers?.length || 0;
                                const maxCount = shift.maxVolunteers || 6;
                                const isFull = enrolledCount >= maxCount;
                                const capacityPercent = Math.min(100, Math.round((enrolledCount / maxCount) * 100));

                                return (
                                  <div
                                    key={shift.id}
                                    className={`p-4 rounded-[4px] border transition-colors space-y-3 ${
                                      isAssigned
                                        ? 'bg-[color:var(--paper-card)] border-[color:var(--rotary-blue)] shadow-xs'
                                        : 'bg-[color:var(--paper-card)] border-[color:var(--line)] hover:border-[color:var(--line)] shadow-xs'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-3 font-[family-name:var(--font-ui)]">
                                      <div>
                                        <div className="flex items-center gap-2 font-[family-name:var(--font-ui)]">
                                          <span className="font-bold text-sm sm:text-base text-[color:var(--ink)]">{shift.name}</span>
                                          {isAssigned && (
                                            <span className="px-2 py-0.5 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] font-bold text-[10px]">
                                              Tura Ta
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)] tabular-nums">
                                          <span>{formatRomaniaDate(shift.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                                          <span>·</span>
                                          <span>{shift.startTime} - {shift.endTime}</span>
                                          <span>·</span>
                                          <span className="font-bold text-[color:var(--rotary-blue)] bg-[color:var(--paper)] px-2 py-0.5 rounded-[4px]">
                                            +{shift.hours} ore
                                          </span>
                                        </div>
                                      </div>

                                      {/* Action Button for Volunteer */}
                                      {!isAdmin && !event.attendanceClosed && currentUserId && (
                                        <button
                                          type="button"
                                          onClick={() => handleVolunteerShiftSignUp(event, shift.id)}
                                          className={`px-3.5 py-1.5 rounded-[4px] text-xs font-bold transition-colors shadow-xs cursor-pointer shrink-0 font-[family-name:var(--font-ui)] ${
                                            isAssigned
                                              ? 'bg-[color:var(--paper)] hover:bg-[color:var(--line)] text-[color:var(--bad)] border border-[color:var(--line)]'
                                              : isFull
                                              ? 'bg-[color:var(--paper)] text-[color:var(--ink-soft)] cursor-not-allowed border border-[color:var(--line)]'
                                              : 'bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)]'
                                          }`}
                                          disabled={!isAssigned && isFull}
                                        >
                                          {isAssigned ? 'Renunță' : isFull ? 'Tură Plină' : 'Înscrie-te'}
                                        </button>
                                      )}
                                    </div>

                                    {/* Capacity Meter */}
                                    <div className="space-y-1.5 pt-0.5 font-[family-name:var(--font-ui)]">
                                      <div className="flex items-center justify-between text-xs font-medium text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                                        <span>Grad ocupare:</span>
                                        <span className={`font-bold ${isFull ? 'text-[color:var(--bad)]' : 'text-[color:var(--ink)]'}`}>
                                          {enrolledCount} / {maxCount} voluntari
                                        </span>
                                      </div>
                                      <div className="w-full bg-[color:var(--paper)] h-2 rounded-[4px] overflow-hidden">
                                        <div
                                          className={`h-full rounded-[4px] transition-all ${
                                            isFull ? 'bg-[color:var(--bad)]' : capacityPercent > 70 ? 'bg-[color:var(--warn)]' : 'bg-[color:var(--rotary-blue)]'
                                          }`}
                                          style={{ width: `${capacityPercent}%` }}
                                        />
                                      </div>
                                    </div>

                                    {/* Assigned Volunteers Chips */}
                                    <div className="pt-2 border-t border-[color:var(--line)] flex flex-wrap items-center gap-1.5 font-[family-name:var(--font-ui)]">
                                      <span className="text-xs font-bold text-[color:var(--ink-soft)] mr-0.5">Echipa:</span>
                                      {shift.assignedMembers && shift.assignedMembers.length > 0 ? (
                                        shift.assignedMembers.map(mId => {
                                          const mObj = members?.find(m => m.id === mId);
                                          return (
                                            <div
                                              key={mId}
                                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-xs font-medium text-[color:var(--ink)]"
                                            >
                                              <img
                                                src={mObj?.avatar || fallbackAvatar(mObj?.name || 'User')}
                                                alt={mObj?.name || 'User'}
                                                className="w-4 h-4 rounded-[4px] object-cover"
                                              />
                                              <span>{mObj?.name?.split(' ')[0] || mId}</span>
                                            </div>
                                          );
                                        })
                                      ) : (
                                        <span className="text-xs text-[color:var(--ink-soft)] italic">0 voluntari înscriși</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Working Committees section */}
                        {event.committees && Object.keys(event.committees).length > 0 && (
                          <div className="bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] p-4 sm:p-5 space-y-3.5 font-[family-name:var(--font-ui)]">
                            <h5 className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] pb-2 border-b border-[color:var(--line)] font-[family-name:var(--font-ui)]">
                              Comitete de Lucru
                            </h5>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-[family-name:var(--font-ui)]">
                              {Object.entries(event.committees).map(([comId, com]) => {
                                const isMyCommittee = currentUserId && com.members?.includes(currentUserId);
                                return (
                                  <div 
                                    key={comId}
                                    className={`p-4 rounded-[4px] border transition-colors space-y-3 ${
                                      isMyCommittee 
                                        ? 'border-[color:var(--rotary-blue)] bg-[color:var(--paper)] shadow-xs' 
                                        : 'border-[color:var(--line)] bg-[color:var(--paper-card)] shadow-xs'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2 font-[family-name:var(--font-ui)]">
                                      <div>
                                        <div className="flex items-center gap-2">
                                          <span className="font-bold text-sm sm:text-base text-[color:var(--ink)]">{com.name}</span>
                                          {isMyCommittee && (
                                            <span className="px-2 py-0.5 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] font-bold text-[10px]">
                                              Comitetul Tău
                                            </span>
                                          )}
                                        </div>
                                        <span className="inline-block mt-1 text-xs font-bold px-2 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                                          +{com.hours} ore / membru
                                        </span>
                                      </div>
                                    </div>

                                    {com.description && (
                                      <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] italic">{com.description}</p>
                                    )}

                                    {/* Committee Members */}
                                    <div className="pt-2 border-t border-[color:var(--line)] flex flex-wrap items-center gap-1.5 font-[family-name:var(--font-ui)]">
                                      <span className="text-xs font-bold text-[color:var(--ink-soft)] mr-0.5">Echipa:</span>
                                      {com.members && com.members.length > 0 ? (
                                        com.members.map(mId => {
                                          const mObj = members?.find(m => m.id === mId);
                                          const isCoord = com.coordinatorId === mId;
                                          return (
                                            <div
                                              key={mId}
                                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-medium bg-[color:var(--paper)] border border-[color:var(--line)]"
                                            >
                                              <img
                                                src={mObj?.avatar || fallbackAvatar(mObj?.name || 'User')}
                                                alt={mObj?.name || 'User'}
                                                className="w-4 h-4 rounded-[4px] object-cover"
                                              />
                                              <span>{mObj?.name?.split(' ')[0] || mId}</span>
                                              {isCoord && <span className="bg-[color:var(--paper)] text-[color:var(--warn)] font-bold text-[9px] px-1.5 py-0.5 rounded-[4px]">Coord</span>}
                                            </div>
                                          );
                                        })
                                      ) : (
                                        <span className="text-xs text-[color:var(--ink-soft)] italic">0 membri</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Event Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 font-[family-name:var(--font-ui)]">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#101D34]/70"
              onClick={() => setIsModalOpen(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.2, ease: easeOut }}
              className="relative w-full max-w-lg bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-4 sm:p-7 h-[90vh] max-h-[720px] flex flex-col font-[family-name:var(--font-ui)] z-10 overflow-hidden"
            >
              <div className="flex justify-between items-center mb-3 sm:mb-4 pb-3 border-b border-[color:var(--line)] shrink-0">
                <h2 className="text-lg sm:text-2xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
                  {editingEvent ? 'Editează Eveniment' : 'Eveniment Nou'}
                </h2>
                <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] rounded-[4px] transition-colors cursor-pointer">
                  <X size={20} />
                </button>
              </div>
              
              <form className="space-y-4 overflow-y-auto overscroll-contain flex-1 min-h-0 pr-1 -mr-1 scrollbar-thin touch-pan-y font-[family-name:var(--font-ui)]" style={{ WebkitOverflowScrolling: 'touch' }} onSubmit={handleSubmit}>
                {/* Title */}
                <div>
                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Titlu Eveniment (Obligatoriu)
                  </label>
                  <input 
                    type="text" 
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    required
                    className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]" 
                    placeholder="Ex: Întâlnire Proiect Camena" 
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Date */}
                  <div>
                    <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Data (Obligatorie)
                    </label>
                    <input 
                      type="date" 
                      value={date}
                      onChange={e => {
                        const newDate = e.target.value;
                        setDate(newDate);
                        if (!endDate || endDate < newDate) {
                          setEndDate(newDate);
                        }
                      }}
                      required
                      className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]" 
                    />
                  </div>

                  {/* Time */}
                  <div>
                    <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                      Ora (Format 24h)
                    </label>
                    <div className="flex gap-2 font-[family-name:var(--font-ui)] tabular-nums">
                      <select 
                        value={hour}
                        onChange={e => setHour(e.target.value)}
                        className="flex-1 px-3 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors cursor-pointer"
                      >
                        {Array.from({length: 24}, (_, i) => i.toString().padStart(2, '0')).map(h => (
                          <option key={h} value={h} className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">{h}</option>
                        ))}
                      </select>
                      <span className="flex items-center font-bold text-[color:var(--ink-soft)] text-base">:</span>
                      <select 
                        value={minute}
                        onChange={e => setMinute(e.target.value)}
                        className="flex-1 px-3 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors cursor-pointer"
                      >
                        {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(m => (
                          <option key={m} value={m} className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Project planned window (De la - Până la) */}
                {type === 'project' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 p-4 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px]">
                    <div className="md:col-span-2">
                      <span className="text-xs font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]">
                        Durata Proiectului · folosită pentru orele de voluntariat
                      </span>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Până la data</label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={e => setEndDate(e.target.value)}
                        required={type === 'project'}
                        className="w-full px-3.5 py-2 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Până la ora</label>
                      <div className="flex gap-2 font-[family-name:var(--font-ui)] tabular-nums">
                        <select
                          value={endHour}
                          onChange={e => setEndHour(e.target.value)}
                          className="flex-1 px-3 py-2 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
                        >
                          {Array.from({length: 24}, (_, i) => i.toString().padStart(2, '0')).map(h => (
                            <option key={h} value={h} className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">{h}</option>
                          ))}
                        </select>
                        <span className="flex items-center font-bold text-[color:var(--ink-soft)] text-base">:</span>
                        <select
                          value={endMinute}
                          onChange={e => setEndMinute(e.target.value)}
                          className="flex-1 px-3 py-2 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] cursor-pointer"
                        >
                          {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(m => (
                            <option key={m} value={m} className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">{m}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="md:col-span-2 text-xs font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] tabular-nums">
                      Durată totală planificată: {computePlannedDurationHours()} ore. Fiecare departament poate avea propriul număr de ore mai jos.
                    </div>
                  </div>
                )}

                {/* Location */}
                <div>
                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Locație (Opțională)
                  </label>
                  <input 
                    type="text" 
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]" 
                    placeholder="Ex: Sediul Central sau Online - Zoom" 
                  />
                </div>

                {/* Type */}
                <div>
                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Tip Eveniment
                  </label>
                  <select 
                    value={type}
                    onChange={e => setType(e.target.value as any)}
                    className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                  >
                    <option value="meeting" className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">Întâlnire</option>
                    <option value="project" className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">Proiect / Acțiune</option>
                    <option value="social" className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">Eveniment</option>
                    <option value="other" className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">Altele</option>
                  </select>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                    Descriere (Opțională)
                  </label>
                  <textarea 
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] resize-none" 
                    placeholder="Detalii suplimentare, agenda discuției..." 
                  />
                </div>

                {/* Shifts Organization Section */}
                <div className="border-t border-[color:var(--line)] pt-4 space-y-3.5 font-[family-name:var(--font-ui)]">
                  <div className={`p-4 rounded-[4px] border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isShiftBased
                      ? 'bg-[color:var(--paper)] border-[color:var(--ok)] shadow-xs'
                      : 'bg-[color:var(--paper)] border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]'
                  }`}>
                    <div className="pr-2 space-y-1">
                      <div className="flex items-center gap-2 font-[family-name:var(--font-ui)]">
                        <span className="font-bold text-xs sm:text-sm text-[color:var(--ink)]">
                          Organizare pe Ture de Voluntariat (Shifts)
                        </span>
                        <span className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold shadow-xs ${
                          isShiftBased
                            ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                            : 'bg-[color:var(--line)] text-[color:var(--ink)]'
                        }`}>
                          {isShiftBased ? 'Activat' : 'Dezactivat'}
                        </span>
                      </div>
                      <p className="text-xs text-[color:var(--ink-soft)]">
                        Pentru acțiuni cu mai multe zile sau intervale orare diferite.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !isShiftBased;
                        setIsShiftBased(next);
                        if (next && formShifts.length === 0) {
                          handleAddShift();
                        }
                      }}
                      className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-[4px] border p-0.5 transition-colors duration-200 ease-in-out focus:outline-none shadow-xs ${
                        isShiftBased
                          ? 'bg-[color:var(--ok)] border-[color:var(--ok)]'
                          : 'bg-[color:var(--ink)] border-[color:var(--ink)]'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5.5 w-6 rounded-[4px] bg-[color:var(--paper-card)] shadow-xs transform transition duration-200 ease-in-out ${
                          isShiftBased ? 'translate-x-7' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {isShiftBased && (
                    <div className="space-y-3 pt-1.5 font-[family-name:var(--font-ui)]">
                      <div className="flex items-center justify-between font-[family-name:var(--font-ui)]">
                        <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-[4px] bg-[color:var(--ok)]" />
                          Ture de Voluntariat Configurate ({formShifts.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleAddShift}
                          className="text-xs font-bold text-[color:var(--paper-card)] bg-[color:var(--rotary-blue)] hover:opacity-90 border border-[color:var(--ok)] px-3.5 py-1.5 rounded-[4px] transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          <Plus size={14} /> + Adaugă Tură
                        </button>
                      </div>

                      {formShifts.length === 0 ? (
                        <p className="text-xs sm:text-sm text-[color:var(--ok)] italic py-3 text-center bg-[color:var(--paper)] rounded-[4px] border border-dashed border-[color:var(--line)]">
                          Apasă butonul <strong>"+ Adaugă Tură"</strong> de mai sus pentru a configura prima tură.
                        </p>
                      ) : (
                        <div className="space-y-3.5">
                          {formShifts.map((shift, sIdx) => (
                            <div key={shift.id} className="p-4 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] space-y-3.5 relative shadow-xs">
                              <div className="flex items-center justify-between border-b border-[color:var(--line)] pb-2.5 font-[family-name:var(--font-ui)]">
                                <span className="text-xs font-bold text-[color:var(--ink)] bg-[color:var(--paper)] px-2.5 py-1 rounded-[4px]">
                                  Configurare Tură #{sIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveShift(shift.id)}
                                  className="text-[color:var(--bad)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer flex items-center gap-1 text-xs font-bold"
                                  title="Elimină Tura"
                                >
                                  <Trash2 size={14} /> Elimină
                                </button>
                              </div>

                              <div>
                                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                  Nume Tură (Obligatoriu)
                                </label>
                                <input
                                  type="text"
                                  value={shift.name}
                                  onChange={e => handleUpdateShiftField(shift.id, 'name', e.target.value)}
                                  required={isShiftBased}
                                  placeholder="Ex: Tura 1 - Vineri După-amiază"
                                  className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                                />
                              </div>

                              {/* Row 1: Data & Capacitate Maxima */}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                <div>
                                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                    Data Turei
                                  </label>
                                  <input
                                    type="date"
                                    value={shift.date}
                                    onChange={e => handleUpdateShiftField(shift.id, 'date', e.target.value)}
                                    required={isShiftBased}
                                    className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                    Capacitate Maximă (Voluntari)
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={shift.maxVolunteers}
                                    onChange={e => handleUpdateShiftField(shift.id, 'maxVolunteers', parseInt(e.target.value, 10) || 1)}
                                    className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] tabular-nums"
                                  />
                                </div>
                              </div>

                              {/* Row 2: Interval Orar (De la -> Pana la) */}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                <div>
                                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                    De la Ora (Început Tură)
                                  </label>
                                  <input
                                    type="time"
                                    value={shift.startTime}
                                    onChange={e => handleUpdateShiftField(shift.id, 'startTime', e.target.value)}
                                    className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                    Până la Ora (Sfârșit Tură)
                                  </label>
                                  <input
                                    type="time"
                                    value={shift.endTime}
                                    onChange={e => handleUpdateShiftField(shift.id, 'endTime', e.target.value)}
                                    className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] tabular-nums"
                                  />
                                </div>
                              </div>

                              <div className="text-xs sm:text-sm font-bold text-[color:var(--ink)] bg-[color:var(--paper)] p-3 rounded-[4px] border border-[color:var(--line)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 font-[family-name:var(--font-ui)]">
                                <span>Durată calculată: <strong className="text-[color:var(--ok)] font-[family-name:var(--font-ui)] tabular-nums">{shift.hours} ore</strong> de voluntariat / membru</span>
                                <span>Voluntari înscriși: <strong className="text-[color:var(--ok)] font-[family-name:var(--font-ui)] tabular-nums">{shift.assignedMembers.length}</strong> / {shift.maxVolunteers}</span>
                              </div>

                              {/* Member Assignment checklist */}
                              <div className="space-y-1.5 font-[family-name:var(--font-ui)]">
                                <label className="block text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
                                  Repartizare Membri (Opțional - voluntarii se pot înscrie și direct din lista de evenimente)
                                </label>
                                <div className="border border-[color:var(--line)] rounded-[4px] p-3 bg-[color:var(--paper)] space-y-2.5">
                                  <div className="flex flex-wrap gap-1.5 font-[family-name:var(--font-ui)]">
                                    {shift.assignedMembers.length === 0 ? (
                                      <span className="text-xs text-[color:var(--ink-soft)] italic">Niciun voluntar selectat manual</span>
                                    ) : (
                                      shift.assignedMembers.map(mId => {
                                        const mObj = members?.find(m => m.id === mId);
                                        return (
                                          <span key={mId} className="inline-flex items-center gap-1.5 bg-[color:var(--paper)] text-[color:var(--rotary-blue)] text-xs font-bold px-2.5 py-1 rounded-[4px] border border-[color:var(--line)] shadow-xs">
                                            {mObj?.name || mId}
                                            <button
                                              type="button"
                                              onClick={() => handleToggleShiftMember(shift.id, mId)}
                                              className="hover:text-[color:var(--bad)] font-bold ml-1 cursor-pointer text-sm"
                                            >
                                              ×
                                            </button>
                                          </span>
                                        );
                                      })
                                    )}
                                  </div>

                                  <input
                                    type="text"
                                    placeholder="Caută voluntar pentru această tură..."
                                    value={shiftSearchQueries[shift.id] || ''}
                                    onChange={e => setShiftSearchQueries(prev => ({ ...prev, [shift.id]: e.target.value }))}
                                    className="w-full px-3 py-2 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm font-medium text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                                  />

                                  <div className="max-h-36 overflow-y-auto border-t border-[color:var(--line)] pt-2 space-y-1 scrollbar-thin">
                                    {members
                                      ?.filter(m => m.role !== 'admin')
                                      .filter(m => {
                                        const q = normalizeDiacritics(shiftSearchQueries[shift.id]);
                                        return !q || normalizeDiacritics(m.name).includes(q) || normalizeDiacritics(m.username).includes(q);
                                      })
                                      .map(m => {
                                        const isSelected = shift.assignedMembers.includes(m.id);
                                        return (
                                          <button
                                            key={m.id}
                                            type="button"
                                            onClick={() => handleToggleShiftMember(shift.id, m.id)}
                                            className={`w-full flex items-center justify-between p-2 rounded-[4px] text-xs sm:text-sm font-medium transition-colors cursor-pointer font-[family-name:var(--font-ui)] ${
                                              isSelected
                                                ? 'bg-[color:var(--paper)] text-[color:var(--rotary-blue)] border border-[color:var(--line)]'
                                                : 'hover:bg-[color:var(--paper)] text-[color:var(--ink)]'
                                            }`}
                                          >
                                            <span className="flex items-center gap-2">
                                              <img
                                                src={m.avatar || fallbackAvatar(m.name)}
                                                alt=""
                                                className="w-4 h-4 rounded-[4px]"
                                              />
                                              {m.name}
                                            </span>
                                            {isSelected ? (
                                              <span className="text-[color:var(--rotary-blue)] font-bold font-[family-name:var(--font-ui)] text-xs">Înscris</span>
                                            ) : (
                                              <span className="text-[color:var(--ink-soft)] font-medium font-[family-name:var(--font-ui)] text-xs">+ Înscrie</span>
                                            )}
                                          </button>
                                        );
                                      })}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Working Committees Section */}
                {type === 'project' && (
                  <div className="border-t border-[color:var(--line)] pt-4 space-y-3.5 font-[family-name:var(--font-ui)]">
                    <div className="flex items-center justify-between font-[family-name:var(--font-ui)]">
                      <h3 className="text-xs sm:text-sm font-bold text-[color:var(--ink)]">Comitete de Lucru</h3>
                      <button
                        type="button"
                        onClick={handleAddCommittee}
                        className="text-xs font-bold text-[color:var(--paper-card)] bg-[color:var(--rotary-blue)] hover:opacity-90 border border-[color:var(--rotary-blue)] px-3.5 py-1.5 rounded-[4px] transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
                      >
                        <Plus size={14} /> Adaugă Comitet
                      </button>
                    </div>

                    {formCommittees.length === 0 ? (
                      <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] italic py-3 text-center bg-[color:var(--paper)] rounded-[4px] border border-dashed border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
                        Nu a fost adăugat niciun comitet. Apasă butonul de mai sus pentru a crea unul.
                      </p>
                    ) : (
                      <div className="space-y-3.5 font-[family-name:var(--font-ui)]">
                        {formCommittees.map((c) => (
                          <div key={c.id} className="relative p-4 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[6px] space-y-3.5 shadow-xs">
                            <button
                              type="button"
                              onClick={() => handleRemoveCommittee(c.id)}
                              className="absolute top-3.5 right-3.5 text-[color:var(--bad)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] p-1.5 rounded-[4px] transition-colors cursor-pointer"
                              title="Elimină Comitet"
                            >
                              <Trash2 size={16} />
                            </button>

                            <div className="pr-6 space-y-3.5">
                              {/* Committee Name */}
                              <div>
                                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Nume Comitet (Obligatoriu)</label>
                                <input
                                  type="text"
                                  value={c.name}
                                  onChange={e => handleUpdateCommitteeField(c.id, 'name', e.target.value)}
                                  required
                                  placeholder="Ex: Logistică, Decor, Sponsori..."
                                  className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)]"
                                />
                              </div>

                              {/* Committee Description */}
                              <div>
                                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Descriere Comitet (Opțională)</label>
                                <textarea
                                  value={c.description}
                                  onChange={e => handleUpdateCommitteeField(c.id, 'description', e.target.value)}
                                  rows={2}
                                  placeholder="Sarcini specifice, agenda..."
                                  className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors resize-none font-[family-name:var(--font-ui)]"
                                />
                              </div>

                              {/* Committee Hours */}
                              <div>
                                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                  Ore Voluntariat (acest departament)
                                </label>
                                <input
                                  type="number"
                                  min="0.5"
                                  step="0.5"
                                  value={c.hours}
                                  onChange={e => handleUpdateCommitteeField(c.id, 'hours', parseFloat(e.target.value) || 0)}
                                  required
                                  placeholder="Ex: 4"
                                  className="w-full px-3.5 py-2 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] tabular-nums"
                                />
                                <p className="text-xs font-medium text-[color:var(--ink-soft)] mt-1">
                                  Fiecare membru din acest comitet primește exact aceste ore la finalizare.
                                </p>
                              </div>

                              {/* Committee Members Multi-Select Dropdown */}
                              <div>
                                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Membri Comitet</label>
                                <div className="border border-[color:var(--line)] rounded-[4px] p-3 bg-[color:var(--paper)] space-y-2.5 font-[family-name:var(--font-ui)]">
                                  {/* Selected members badges */}
                                  <div className="flex flex-wrap gap-1.5 font-[family-name:var(--font-ui)]">
                                    {c.members.length === 0 ? (
                                      <span className="text-xs text-[color:var(--ink-soft)] italic">Niciun membru selectat</span>
                                    ) : (
                                      c.members.map(memberId => {
                                        const mObj = members?.find(m => m.id === memberId);
                                        return (
                                          <span key={memberId} className="inline-flex items-center gap-1.5 bg-[color:var(--paper)] text-[color:var(--rotary-blue)] text-xs font-bold px-2.5 py-1 rounded-[4px] border border-[color:var(--line)] shadow-xs">
                                            {mObj?.name || memberId}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const updatedMembers = c.members.filter(id => id !== memberId);
                                                handleUpdateCommitteeField(c.id, 'members', updatedMembers);
                                              }}
                                              className="hover:text-[color:var(--bad)] font-bold ml-1 text-sm cursor-pointer"
                                            >
                                              ×
                                            </button>
                                          </span>
                                        );
                                      })
                                    )}
                                  </div>

                                  <input
                                    type="text"
                                    placeholder="Caută membru..."
                                    value={memberSearchQueries[c.id] || ''}
                                    onChange={e => setMemberSearchQueries(prev => ({ ...prev, [c.id]: e.target.value }))}
                                    className="w-full px-3 py-2 bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm font-medium text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
                                  />

                                  {/* Scrollable checklist of members */}
                                  <div className="max-h-36 overflow-y-auto border-t border-[color:var(--line)] pt-2 space-y-1 scrollbar-thin">
                                    {members
                                      ?.filter(m => {
                                        const q = normalizeDiacritics(memberSearchQueries[c.id]);
                                        return !q || normalizeDiacritics(m.name).includes(q) || normalizeDiacritics(m.username).includes(q);
                                      })
                                      .map(m => {
                                        const isSelected = c.members.includes(m.id);
                                        return (
                                          <button
                                            key={m.id}
                                            type="button"
                                            onClick={() => {
                                              const updatedMembers = isSelected
                                                ? c.members.filter(id => id !== m.id)
                                                : [...c.members, m.id];
                                              handleUpdateCommitteeField(c.id, 'members', updatedMembers);
                                            }}
                                            className={`w-full flex items-center justify-between p-2 rounded-[4px] text-xs sm:text-sm font-medium transition-all cursor-pointer font-[family-name:var(--font-ui)] ${
                                              isSelected
                                                ? 'bg-[color:var(--paper)] border border-[color:var(--line)] text-[color:var(--rotary-blue)]'
                                                : 'hover:bg-[color:var(--paper)] border border-transparent text-[color:var(--ink)]'
                                            }`}
                                          >
                                            <div className="flex items-center gap-2">
                                              <img
                                                src={m.avatar || fallbackAvatar(m.name)}
                                                alt={m.name}
                                                className="w-4 h-4 rounded-[4px]"
                                              />
                                              <span>{m.name}</span>
                                            </div>
                                            {isSelected && <span className="text-[color:var(--rotary-blue)] font-bold font-[family-name:var(--font-ui)] text-xs">✓</span>}
                                          </button>
                                        );
                                      })}
                                  </div>
                                </div>
                              </div>

                              {/* Coordinator Selector */}
                              <div>
                                <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">
                                  Coordonator (Șef Comitet) - Opțional
                                </label>
                                <div className="relative font-[family-name:var(--font-ui)]">
                                  <select
                                    value={c.coordinatorId || ''}
                                    onChange={e => handleUpdateCommitteeField(c.id, 'coordinatorId', e.target.value || null)}
                                    className="w-full px-3.5 py-2 bg-[color:var(--paper-card)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm font-medium text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                                  >
                                    <option value="" className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">Niciunul / Fără Coordonator</option>
                                    {c.members.map(memberId => {
                                      const mObj = members?.find(m => m.id === memberId);
                                      return (
                                        <option key={memberId} value={memberId} className="bg-[color:var(--paper-card)] text-[color:var(--ink)]">
                                          {mObj?.name || memberId}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 pb-1 sticky bottom-0 bg-[color:var(--paper-card)] border-t border-[color:var(--line)] z-10 font-[family-name:var(--font-ui)] shrink-0">
                  <button type="submit" className="w-full py-2.5 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] font-bold text-xs shadow-xs cursor-pointer">
                    {editingEvent ? 'Salvează Modificările' : 'Creează Eveniment'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Request Absence Member Modal */}
      <AnimatePresence>
        {requestingAbsenceFor && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 font-[family-name:var(--font-ui)]">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#101D34]/70"
              onClick={() => setRequestingAbsenceFor(null)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm bg-[color:var(--paper-card)] rounded-[6px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] p-5 sm:p-6 font-[family-name:var(--font-ui)] border border-[color:var(--line)] z-10 max-h-[calc(100dvh-2rem)] sm:max-h-[90dvh] overflow-y-auto overscroll-contain touch-pan-y"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="flex justify-between items-start mb-3.5 font-[family-name:var(--font-ui)]">
                <h3 className="text-base sm:text-lg font-bold text-[color:var(--ink)]">Cere Învoire</h3>
                <button onClick={() => setRequestingAbsenceFor(null)} className="p-1.5 hover:bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] rounded-[4px] cursor-pointer">
                  <X size={18} />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-medium mb-4 font-[family-name:var(--font-ui)] leading-relaxed">
                Te rugăm să motivezi absența pentru <span className="font-bold text-[color:var(--ink)]">{requestingAbsenceFor.title}</span>. Cererea va fi analizată de administratori.
              </p>
              
              <form onSubmit={handleAbsenceSubmit} className="space-y-3.5 font-[family-name:var(--font-ui)]">
                <div>
                  <label className="block text-xs font-bold text-[color:var(--ink)] mb-1.5 font-[family-name:var(--font-ui)]">Motiv Învoire</label>
                  <textarea 
                    required
                    rows={4}
                    value={absenceReason}
                    onChange={e => setAbsenceReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] text-sm focus:outline-none focus:border-[color:var(--rotary-blue)] resize-none text-[color:var(--ink)] placeholder:text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]"
                    placeholder="Scrie aici motivul absenței..."
                  />
                </div>
                <button type="submit" className="w-full py-3 bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] font-bold rounded-[4px] text-xs sm:text-sm transition-all shadow-xs cursor-pointer font-[family-name:var(--font-ui)]">
                  Trimite Cererea
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
