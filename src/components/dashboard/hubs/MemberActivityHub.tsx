import React, { useState, useEffect, lazy, Suspense } from 'react';
import { CheckCircle, Calendar as CalendarIcon } from 'lucide-react';

const AttendanceView = lazy(() => import('../views/AttendanceView').then(m => ({ default: m.AttendanceView })));
const EventsView = lazy(() => import('../views/EventsView').then(m => ({ default: m.EventsView })));

interface MemberActivityHubProps {
  initialSubtab?: 'prezenta' | 'calendar';
  members: any[];
  onUpdateMember: (m: any) => void;
  isAdmin: boolean;
  currentUserId: string;
  currentUserObj?: any;
  preselectedEventId?: string;
}

export const MemberActivityHub: React.FC<MemberActivityHubProps> = ({
  initialSubtab = 'prezenta',
  members,
  onUpdateMember,
  isAdmin,
  currentUserId,
  currentUserObj,
  preselectedEventId,
}) => {
  const [subtab, setSubtab] = useState<'prezenta' | 'calendar'>(initialSubtab);
  const [activePreselectedEventId, setActivePreselectedEventId] = useState<string | undefined>(preselectedEventId);

  useEffect(() => {
    if (initialSubtab) {
      setSubtab(initialSubtab);
    }
  }, [initialSubtab]);

  useEffect(() => {
    if (preselectedEventId) {
      setActivePreselectedEventId(preselectedEventId);
    }
  }, [preselectedEventId]);

  const tabs = [
    { id: 'prezenta', label: 'Prezență & Motivări', icon: CheckCircle, desc: 'Verifică prezențele și trimite cereri de motivare' },
    { id: 'calendar', label: 'Calendar Evenimente', icon: CalendarIcon, desc: 'Programul ședințelor, proiectelor și RSVP' },
  ];

  return (
    <div className="space-y-6 font-[family-name:var(--font-ui)]">
      {/* Hub Header Sub-tab Navigation */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)] overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = subtab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSubtab(tab.id as 'prezenta' | 'calendar')}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-[4px] text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[color:var(--rotary-blue)] text-[color:var(--paper-card)] shadow-xs'
                    : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)] hover:bg-[color:var(--paper)]'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-view Content */}
      <Suspense fallback={<div className="h-48 rounded-[4px] bg-[color:var(--paper)] animate-pulse motion-reduce:animate-none" />}>
        {subtab === 'prezenta' && (
          <AttendanceView
            members={members}
            onUpdateMember={onUpdateMember}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            currentUserObj={currentUserObj}
            preselectedEventId={activePreselectedEventId}
          />
        )}
        {subtab === 'calendar' && (
          <EventsView
            isAdmin={isAdmin}
            members={members}
            currentUserId={currentUserId}
            currentUserObj={currentUserObj}
            onUpdateMember={onUpdateMember}
            onNavigateToAttendance={(eventId) => {
              setActivePreselectedEventId(eventId);
              setSubtab('prezenta');
            }}
          />
        )}
      </Suspense>
    </div>
  );
};
