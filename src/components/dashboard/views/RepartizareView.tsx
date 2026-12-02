import { useState, useEffect, useMemo } from 'react';
import { 
  Users2, Plus, Trash2, Search, Check, Sparkles, FolderKanban, 
  Shield, Save, Calendar, Clock
} from 'lucide-react';
import { supabase } from '../../../supabase';
import { toast } from '../../ui/Toast';
import { isSystemAccount } from '../../../utils/supabaseService';
import { formatRomaniaDate } from '../../../utils/romaniaTime';
import { normalizeDiacritics } from '../../../utils/text';

interface Committee {
  id: string;
  name: string;
  description: string;
  coordinatorId: string | null;
  members: string[];
  hours: number;
}

interface RepartizareViewProps {
  isAdmin: boolean;
  members: any[];
  currentUserId?: string;
}

export function RepartizareView({ isAdmin, members }: RepartizareViewProps) {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [selectedSkillFilter, setSelectedSkillFilter] = useState<string>('Toate');

  // Fetch projects from events table
  const fetchProjects = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('type', 'project')
        .order('date', { ascending: false });

      if (error) throw error;
      const projects = data || [];
      setEvents(projects);

      if (projects.length > 0 && !selectedProjectId) {
        setSelectedProjectId(projects[0].id);
      }
    } catch (err) {
      console.error('Error fetching project events:', err);
      toast.error('Eroare la încărcarea proiectelor.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();

    const channel = supabase
      .channel('repartizare_events_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        fetchProjects();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const currentProject = useMemo(() => {
    return events.find(p => p.id === selectedProjectId) || null;
  }, [events, selectedProjectId]);

  // Load committees of selected project
  useEffect(() => {
    if (!currentProject) {
      setCommittees([]);
      return;
    }

    const rawCommittees = currentProject.committees || {};
    const commList: Committee[] = Object.entries(rawCommittees)
      .filter(([id, c]) => id !== '__shiftsMeta' && c && typeof c === 'object')
      .map(([id, c]: [string, any]) => ({
        id,
        name: c.name || '',
        description: c.description || '',
        coordinatorId: c.coordinatorId || null,
        members: Array.isArray(c.members) ? c.members : [],
        hours: Number(c.hours) || 1,
      }));

    setCommittees(commList);
  }, [currentProject]);

  // All skill tags available across members
  const allSkills = useMemo(() => {
    const skillSet = new Set<string>();
    members.forEach(m => {
      if (Array.isArray(m.skills)) {
        m.skills.forEach((s: string) => skillSet.add(s));
      }
    });
    return Array.from(skillSet);
  }, [members]);

  // Filtered members list
  const filteredMembers = useMemo(() => {
    const q = normalizeDiacritics(memberSearchQuery);
    return members
      .filter(m => !isSystemAccount(m))
      .filter(m => {
        const nameMatch = !q ||
                          normalizeDiacritics(m.name).includes(q) ||
                          normalizeDiacritics(m.nickname).includes(q);
        
        const skillMatch = selectedSkillFilter === 'Toate' || 
                           (Array.isArray(m.skills) && m.skills.includes(selectedSkillFilter));
        
        return nameMatch && skillMatch;
      });
  }, [members, memberSearchQuery, selectedSkillFilter]);

  // Statistics for the selected project
  const projectStats = useMemo(() => {
    const validMembers = members.filter(m => !isSystemAccount(m));
    const totalMembersAssignedSet = new Set<string>();
    committees.forEach(c => {
      c.members.forEach(mId => totalMembersAssignedSet.add(mId));
      if (c.coordinatorId) totalMembersAssignedSet.add(c.coordinatorId);
    });

    const unassignedCount = Math.max(0, validMembers.length - totalMembersAssignedSet.size);

    return {
      assignedCount: totalMembersAssignedSet.size,
      unassignedCount,
      totalCommittees: committees.length
    };
  }, [committees, members]);

  // Handle adding a new committee
  const handleAddCommittee = () => {
    const newId = `comm_${Date.now()}`;
    const newComm: Committee = {
      id: newId,
      name: 'Comitet Nou',
      description: '',
      coordinatorId: null,
      members: [],
      hours: 2,
    };
    setCommittees(prev => [...prev, newComm]);
  };

  // Handle removing a committee
  const handleRemoveCommittee = (commId: string) => {
    setCommittees(prev => prev.filter(c => c.id !== commId));
  };

  // Handle updating fields of a committee
  const handleUpdateCommittee = (commId: string, field: keyof Committee, value: any) => {
    setCommittees(prev => prev.map(c => c.id === commId ? { ...c, [field]: value } : c));
  };

  // Toggle member assignment to a committee
  const handleToggleMember = (commId: string, memberId: string) => {
    setCommittees(prev => prev.map(c => {
      if (c.id !== commId) return c;
      const isMember = c.members.includes(memberId);
      const updatedMembers = isMember
        ? c.members.filter(id => id !== memberId)
        : [...c.members, memberId];
      return { ...c, members: updatedMembers };
    }));
  };

  // Save changes to Supabase
  const handleSave = async () => {
    if (!selectedProjectId || !currentProject) return;

    // Validation
    const hasEmptyName = committees.some(c => !c.name.trim());
    if (hasEmptyName) {
      toast.error('Fiecare comitet trebuie să aibă un nume completat.');
      return;
    }

    setIsSaving(true);
    try {
      const committeesRecord: Record<string, any> = {};
      if (currentProject.committees?.__shiftsMeta) {
        committeesRecord.__shiftsMeta = currentProject.committees.__shiftsMeta;
      }
      committees.forEach(c => {
        committeesRecord[c.id] = {
          name: c.name.trim(),
          description: c.description.trim(),
          coordinatorId: c.coordinatorId || null,
          members: c.members,
          hours: Number(c.hours) || 1,
        };
      });

      const { error } = await supabase
        .from('events')
        .update({ committees: committeesRecord })
        .eq('id', selectedProjectId);

      if (error) throw error;

      toast.success('Repartizarea pe comitete a fost salvată.');
      // Refetch to align state
      fetchProjects();
    } catch (err) {
      console.error('Error saving committees allocation:', err);
      toast.error('Eroare la salvarea repartizării pe comitete.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loading && events.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-10 h-10 border-4 border-[color:var(--rotary-blue)] border-t-transparent rounded-full animate-spin motion-reduce:animate-none"></div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 max-w-7xl mx-auto font-[family-name:var(--font-ui)] pb-12">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 rounded-[6px] border border-[color:var(--line)] bg-[color:var(--paper-card)] shadow-xs">
        <div>
          <h2 className="text-2xl sm:text-3xl font-semibold font-[family-name:var(--font-display)] text-[color:var(--ink)]">
            Repartizare pe comitete
          </h2>
          <p className="text-xs sm:text-sm font-medium text-[color:var(--ink-soft)] mt-1 font-[family-name:var(--font-ui)]">
            Alege proiectul și așază voluntarii în comitete.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={handleSave}
            disabled={isSaving || !selectedProjectId}
            className="bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] px-3.5 py-2 rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
          >
            <Save size={15} />
            {isSaving ? 'Se salvează…' : 'Salvează repartizarea'}
          </button>
        )}
      </div>

      {/* 1. Project Selector & Global Metrics Card */}
      <div className="bg-[color:var(--paper-card)] p-5 sm:p-6 rounded-[6px] border border-[color:var(--line)] shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <label className="text-xs font-bold text-[color:var(--ink)] flex items-center gap-2 mb-1.5 font-[family-name:var(--font-ui)]">
              <FolderKanban size={16} className="text-[color:var(--rotary-blue)]" />
              Proiectul Selectat:
            </label>
            <p className="text-xs sm:text-sm text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Alege proiectul pentru care dorești să gestionezi comitetele și voluntarii.</p>
          </div>

          {events.length === 0 ? (
            <span className="text-xs sm:text-sm text-[color:var(--warn)] bg-[color:var(--paper)] px-3 py-1.5 rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)]">
              Nu există proiecte create în Calendar.
            </span>
          ) : (
            <select
              value={selectedProjectId}
              onChange={e => setSelectedProjectId(e.target.value)}
              className="px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] transition-colors w-full sm:w-80 cursor-pointer shadow-xs font-[family-name:var(--font-ui)]"
            >
              {events.map(p => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.date})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Selected Project Summary Bar */}
        {currentProject && (
          <dl className="pt-4 border-t border-[color:var(--line)] grid grid-cols-1 sm:grid-cols-3 sm:divide-x divide-[color:var(--line)]">
            <div className="py-2 sm:px-4 first:sm:pl-0">
              <dt className="text-xs font-semibold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Comitete active</dt>
              <dd className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--ink)]">{projectStats.totalCommittees} <span className="text-sm font-normal text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">departamente</span></dd>
            </div>
            <div className="py-2 sm:px-4">
              <dt className="text-xs font-semibold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Membri repartizați</dt>
              <dd className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--ink)]">{projectStats.assignedCount} <span className="text-sm font-normal text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">voluntari</span></dd>
            </div>
            <div className="py-2 sm:px-4">
              <dt className="text-xs font-semibold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">Nerepartizați la acest proiect</dt>
              <dd className="text-2xl font-semibold font-[family-name:var(--font-display)] tabular-nums text-[color:var(--warn)]">{projectStats.unassignedCount} <span className="text-sm font-normal text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">voluntari</span></dd>
            </div>
          </dl>
        )}
      </div>

      {/* 2. Standalone Shifts Live Card if Shift-Based Project */}
      {currentProject?.isShiftBased && currentProject?.shifts && currentProject.shifts.length > 0 && (
        <div className="bg-[color:var(--paper-card)] p-5 sm:p-6 rounded-[6px] border border-[color:var(--line)] shadow-xs space-y-4 font-[family-name:var(--font-ui)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[color:var(--line)]">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[color:var(--rotary-blue)]" />
              <h3 className="text-xs sm:text-sm font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]">
                Ture de voluntariat ({currentProject.shifts.length})
              </h3>
            </div>
            <span className="text-xs sm:text-sm font-bold text-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)] tabular-nums">
              Total locuri: {currentProject.shifts.reduce((sum: number, s: any) => sum + (s.assignedMembers?.length || 0), 0)} / {currentProject.shifts.reduce((sum: number, s: any) => sum + (s.maxVolunteers || 0), 0)} ocupate
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {currentProject.shifts.map((shift: any) => {
              const enrolledCount = shift.assignedMembers?.length || 0;
              const maxCount = shift.maxVolunteers || 6;
              const isFull = enrolledCount >= maxCount;

              return (
                <div key={shift.id} className="p-4 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] space-y-2.5 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm text-[color:var(--ink)] block font-[family-name:var(--font-ui)]">{shift.name}</span>
                      <span className="text-xs text-[color:var(--ink-soft)] flex items-center gap-2 mt-0.5 font-[family-name:var(--font-ui)]">
                        <span className="flex items-center gap-1"><Calendar size={12} className="text-[color:var(--ink-soft)]" /> {formatRomaniaDate(shift.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span>·</span>
                        <span className="flex items-center gap-1"><Clock size={12} className="text-[color:var(--ink-soft)]" /> {shift.startTime} - {shift.endTime}</span>
                      </span>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] shrink-0 font-[family-name:var(--font-ui)] tabular-nums">
                      +{shift.hours}h
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs sm:text-sm font-semibold font-[family-name:var(--font-ui)]">
                    <span className="text-[color:var(--ink-soft)]">Voluntari înscriși:</span>
                    <span className={isFull ? 'text-[color:var(--bad)] font-bold font-[family-name:var(--font-ui)] tabular-nums' : 'text-[color:var(--ink)] font-bold font-[family-name:var(--font-ui)] tabular-nums'}>
                      {enrolledCount} / {maxCount}
                    </span>
                  </div>

                  <div className="w-full bg-[color:var(--line)] h-2 rounded-[4px] overflow-hidden">
                    <div
                      className={`h-full rounded-[4px] transition-all ${isFull ? 'bg-[color:var(--bad)]' : 'bg-[color:var(--rotary-blue)]'}`}
                      style={{ width: `${Math.min(100, Math.round((enrolledCount / maxCount) * 100))}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[color:var(--line)]">
                    {shift.assignedMembers && shift.assignedMembers.length > 0 ? (
                      shift.assignedMembers.map((mId: string) => {
                        const mObj = members?.find(m => m.id === mId);
                        return (
                          <span key={mId} className="px-2.5 py-1 rounded-[4px] bg-[color:var(--paper-card)] border border-[color:var(--line)] text-xs font-semibold text-[color:var(--rotary-blue)] shadow-xs font-[family-name:var(--font-ui)]">
                            {mObj?.name?.split(' ')[0] || mId}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-xs text-[color:var(--ink-soft)] italic font-[family-name:var(--font-ui)]">0 voluntari</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Flexibility Banner */}
      <div className="p-4 sm:p-5 rounded-[4px] bg-[color:var(--paper)] border border-[color:var(--line)] text-[color:var(--rotary-blue)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-[family-name:var(--font-ui)]">
        <div className="flex items-center gap-3">
          <Sparkles size={20} className="text-[color:var(--rotary-blue)] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold font-[family-name:var(--font-ui)] leading-relaxed">
            <strong>Repartizare 100% Flexibilă & Editabilă</strong>: Poți muta oricând voluntarii între comitete sau îi poți scoate/adăuga cu 1 click dacă intervin schimbări în program.
          </span>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={handleAddCommittee}
            className="px-4 py-2.5 text-xs sm:text-sm font-bold bg-[color:var(--rotary-blue)] hover:opacity-90 text-[color:var(--paper-card)] rounded-[4px] transition-colors flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer font-[family-name:var(--font-ui)]"
          >
            <Plus size={15} /> + Comitet Nou
          </button>
        )}
      </div>

      {/* Main Content Layout (Grid: Committees on Left, Members List on Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Committees of the project (8 Cols) */}
        <div className="lg:col-span-8 space-y-4 font-[family-name:var(--font-ui)]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-bold text-[color:var(--ink-soft)] flex items-center gap-2 font-[family-name:var(--font-ui)]">
              <Users2 size={16} className="text-[color:var(--rotary-blue)]" />
              Comitetele Proiectului
            </h3>

            {isAdmin && (
              <button
                type="button"
                onClick={handleAddCommittee}
                className="px-3.5 py-1.5 text-xs font-bold bg-[color:var(--paper)] text-[color:var(--rotary-blue)] hover:bg-[color:var(--line)] border border-[color:var(--line)] rounded-[4px] transition-colors flex items-center gap-1 font-[family-name:var(--font-ui)] cursor-pointer"
              >
                <Plus size={14} /> ADAUGĂ COMITET
              </button>
            )}
          </div>

          {committees.length === 0 ? (
            <div className="p-10 text-center bg-[color:var(--paper-card)] border border-dashed border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] rounded-[4px] space-y-3 font-[family-name:var(--font-ui)]">
              <Users2 size={36} className="mx-auto text-[color:var(--ink-soft)]" />
              <p className="text-sm font-semibold text-[color:var(--ink-soft)]">
                Nu a fost creat niciun comitet de lucru pentru acest proiect.
              </p>
              {isAdmin && (
                <button
                  onClick={handleAddCommittee}
                  className="px-4 py-2 bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] rounded-[4px] text-xs sm:text-sm font-bold hover:opacity-90 transition-colors font-[family-name:var(--font-ui)] cursor-pointer"
                >
                  Adaugă Primul Comitet
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {committees.map((comm) => (
                <div 
                  key={comm.id} 
                  className="bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-5 sm:p-6 shadow-xs space-y-4 relative group font-[family-name:var(--font-ui)]"
                >
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCommittee(comm.id)}
                      className="absolute top-4 right-4 p-1.5 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] hover:bg-[color:var(--paper)] rounded-[4px] transition-colors cursor-pointer"
                      title="Șterge comitetul"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}

                  {/* Committee Header Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pr-8">
                    <div className="sm:col-span-8">
                      <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 font-[family-name:var(--font-ui)]">Nume Departament / Comitet</label>
                      <input
                        type="text"
                        value={comm.name}
                        onChange={e => handleUpdateCommittee(comm.id, 'name', e.target.value)}
                        disabled={!isAdmin}
                        placeholder="Ex: Logistică & Decor, Imagine Publică..."
                        className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] disabled:opacity-80 font-[family-name:var(--font-ui)]"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 font-[family-name:var(--font-ui)]">Ore Voluntariat</label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0.5"
                          step="0.5"
                          value={comm.hours}
                          onChange={e => handleUpdateCommittee(comm.id, 'hours', parseFloat(e.target.value) || 0)}
                          disabled={!isAdmin}
                          className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] disabled:opacity-80 pr-12 font-[family-name:var(--font-ui)] tabular-nums"
                        />
                        <span className="absolute right-3 top-2.5 text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">ore</span>
                      </div>
                    </div>
                  </div>

                  {/* Coordinator & Description */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 flex items-center gap-1 font-[family-name:var(--font-ui)]">
                        <Shield size={13} className="text-[color:var(--warn)]" />
                        Șef Comitet / Coordonator
                      </label>
                      <select
                        value={comm.coordinatorId || ''}
                        onChange={e => handleUpdateCommittee(comm.id, 'coordinatorId', e.target.value || null)}
                        disabled={!isAdmin}
                        className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] disabled:opacity-80 font-[family-name:var(--font-ui)] cursor-pointer"
                      >
                        <option value="">-- Fără Coordonator Desemnat --</option>
                        {members.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.nickname ? `(@${m.nickname})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-6">
                      <label className="block text-xs font-bold text-[color:var(--ink-soft)] mb-1.5 font-[family-name:var(--font-ui)]">Descriere & Sarcini</label>
                      <input
                        type="text"
                        value={comm.description}
                        onChange={e => handleUpdateCommittee(comm.id, 'description', e.target.value)}
                        disabled={!isAdmin}
                        placeholder="Ex: Achiziționare materiale, amenajare sală..."
                        className="w-full px-4 py-2.5 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-sm text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] disabled:opacity-80 font-[family-name:var(--font-ui)]"
                      />
                    </div>
                  </div>

                  {/* Assigned Members Badges */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)]">
                        Membri Repartizați ({comm.members.length})
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-2 p-3 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] min-h-[48px]">
                      {comm.members.length === 0 ? (
                        <span className="text-xs sm:text-sm text-[color:var(--ink-soft)] italic flex items-center gap-1 py-1 font-[family-name:var(--font-ui)]">
                          Niciun membru repartizat în acest comitet. Selectează din lista din dreapta pentru a adăuga.
                        </span>
                      ) : (
                        comm.members.map(memberId => {
                          const member = members.find(m => m.id === memberId);
                          const isCoordinator = comm.coordinatorId === memberId;

                          return (
                            <span 
                              key={memberId}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] text-xs sm:text-sm font-bold border transition-colors font-[family-name:var(--font-ui)] ${
                                isCoordinator 
                                  ? 'bg-[color:var(--paper)] text-[color:var(--warn)] border-[color:var(--line)]' 
                                  : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border-[color:var(--line)] shadow-xs'
                              }`}
                            >
                              {(member?.avatar || member?.photo_url || member?.photoUrl) ? (
                                <img
                                  src={member.avatar || member.photo_url || member.photoUrl}
                                  alt=""
                                  className="w-5 h-5 rounded-[4px] object-cover shrink-0 border border-[color:var(--line)]"
                                />
                              ) : (
                                <span className="w-5 h-5 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] flex items-center justify-center text-[10px] font-bold shrink-0">
                                  {member?.name ? member.name.charAt(0) : '?'}
                                </span>
                              )}
                              <span>{member?.name || 'Membru'}</span>
                              {isCoordinator && (
                                <span className="text-[9px] font-bold bg-[color:var(--paper)] text-[color:var(--warn)] px-1.5 py-0.5 rounded-[4px] font-[family-name:var(--font-ui)]">Șef</span>
                              )}

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleMember(comm.id, memberId)}
                                  className="ml-1 text-[color:var(--ink-soft)] hover:text-[color:var(--bad)] font-bold hover:bg-[color:var(--paper)] w-4 h-4 rounded-[4px] flex items-center justify-center text-sm cursor-pointer"
                                  title="Elimină din comitet"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Member Selection & Skills helper (4 Cols) */}
        <div className="lg:col-span-4 space-y-4 font-[family-name:var(--font-ui)]">
          <div className="bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] p-4 sm:p-5 shadow-xs space-y-4 sticky top-6">
            <h3 className="text-xs sm:text-sm font-bold text-[color:var(--ink)] flex items-center gap-2 font-[family-name:var(--font-ui)]">
              <Sparkles size={16} className="text-[color:var(--warn)]" />
              Membri Club & Abilități
            </h3>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-3 text-[color:var(--ink-soft)]" size={15} />
              <input
                type="text"
                placeholder="Caută voluntar..."
                value={memberSearchQuery}
                onChange={e => setMemberSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 bg-[color:var(--paper)] border border-[color:var(--line)] rounded-[4px] text-xs sm:text-sm font-bold text-[color:var(--ink)] focus:outline-none focus:border-[color:var(--rotary-blue)] font-[family-name:var(--font-ui)]"
              />
            </div>

            {/* Skill Filter Chips */}
            {allSkills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto no-scrollbar py-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedSkillFilter('Toate')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] cursor-pointer ${
                    selectedSkillFilter === 'Toate'
                      ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                      : 'bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:bg-[color:var(--line)]'
                  }`}
                >
                  Toate
                </button>
                {allSkills.map(skill => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => setSelectedSkillFilter(skill)}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-bold font-[family-name:var(--font-ui)] cursor-pointer ${
                      selectedSkillFilter === skill
                        ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)]'
                        : 'bg-[color:var(--paper)] text-[color:var(--ink-soft)] hover:bg-[color:var(--line)]'
                    }`}
                  >
                    {skill}
                  </button>
                ))}
              </div>
            )}

            {/* Members Quick Allocation List */}
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
              {filteredMembers.map(m => {
                return (
                  <div
                    key={m.id}
                    className="p-3 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)] hover:bg-[color:var(--line)] transition-colors space-y-2.5 font-[family-name:var(--font-ui)]"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {(m.avatar || m.photo_url || m.photoUrl) ? (
                          <img
                            src={m.avatar || m.photo_url || m.photoUrl}
                            alt=""
                            className="w-7 h-7 rounded-[4px] object-cover shrink-0 border border-[color:var(--line)]"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-[4px] bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] flex items-center justify-center font-bold text-xs shrink-0">
                            {m.name ? m.name.charAt(0) : '?'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm font-bold text-[color:var(--ink)] block truncate font-[family-name:var(--font-ui)]">
                            {m.name}
                          </span>
                          {m.nickname && (
                            <span className="text-xs text-[color:var(--ink-soft)] font-medium block font-[family-name:var(--font-ui)] tabular-nums">
                              @{m.nickname}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Member skills */}
                    {Array.isArray(m.skills) && m.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {m.skills.map((s: string) => (
                          <span key={s} className="px-2 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[color:var(--rotary-blue)] text-xs font-bold font-[family-name:var(--font-ui)]">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Committee Toggle Action Buttons */}
                    {isAdmin && committees.length > 0 && (
                      <div className="pt-2 border-t border-[color:var(--line)] flex flex-wrap gap-1.5">
                        <span className="text-xs font-bold text-[color:var(--ink-soft)] self-center mr-1 font-[family-name:var(--font-ui)]">Repartizează în:</span>
                        {committees.map(comm => {
                          const isInComm = comm.members.includes(m.id);
                          return (
                            <button
                              key={comm.id}
                              type="button"
                              onClick={() => handleToggleMember(comm.id, m.id)}
                              className={`px-2 py-1 rounded-[4px] text-xs font-bold transition-colors flex items-center gap-1 font-[family-name:var(--font-ui)] cursor-pointer ${
                                isInComm
                                  ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                                  : 'bg-[color:var(--paper-card)] text-[color:var(--ink)] border border-[color:var(--line)] hover:border-[color:var(--rotary-blue)]'
                              }`}
                            >
                              {isInComm && <Check size={11} />}
                              <span>{comm.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredMembers.length === 0 && (
                <div className="text-center py-6 text-xs sm:text-sm text-[color:var(--ink-soft)] italic font-[family-name:var(--font-ui)]">
                  Nu a fost găsit niciun membru conform căutării.
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
