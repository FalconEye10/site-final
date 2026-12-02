import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Users, Users2, CheckCircle, Calendar, ShieldCheck } from 'lucide-react';

const MembersView = lazy(() => import('../views/MembersView').then(m => ({ default: m.MembersView })));
const RepartizareView = lazy(() => import('../views/RepartizareView').then(m => ({ default: m.RepartizareView })));
const AttendanceView = lazy(() => import('../views/AttendanceView').then(m => ({ default: m.AttendanceView })));
const EventsView = lazy(() => import('../views/EventsView').then(m => ({ default: m.EventsView })));

interface AdminTeamHubProps {
  initialSubtab?: string;
  members: any[];
  onUpdateMember: (m: any) => void;
  onMemberDeleted?: (deletedMemberId: string) => void;
  onAddMemberClick: () => void;
  isAdmin: boolean;
  currentUserId: string;
  currentUserObj: any;
  preselectedEventId?: string;
  membersViewSeed?: { search?: string; memberId?: string };
}

export const AdminTeamHub: React.FC<AdminTeamHubProps> = ({
  initialSubtab = 'membri',
  members,
  onUpdateMember,
  onMemberDeleted,
  onAddMemberClick,
  isAdmin,
  currentUserId,
  currentUserObj,
  preselectedEventId,
  membersViewSeed,
}) => {
  const [subtab, setSubtab] = useState<string>(initialSubtab);

  useEffect(() => {
    if (initialSubtab) {
      setSubtab(initialSubtab);
    }
  }, [initialSubtab]);

  useEffect(() => {
    if (preselectedEventId) {
      setSubtab('prezenta');
    }
  }, [preselectedEventId]);

  const tabs = [
    { id: 'membri', label: 'Gestiune Membri', icon: Users },
    { id: 'repartizare', label: 'Repartizare Comitete', icon: Users2 },
    { id: 'prezenta', label: 'Prezență & Pontaj', icon: CheckCircle },
    { id: 'calendar', label: 'Calendar & Evenimente', icon: Calendar },
  ];

  return (
    <div className="space-y-6 font-[family-name:var(--font-ui)]">
      {/* Hub Subtab Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-[color:var(--paper)] rounded-[4px] border border-[color:var(--line)] font-[family-name:var(--font-ui)] overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = subtab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSubtab(tab.id)}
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

        <div className="hidden md:flex items-center gap-2 text-xs text-[color:var(--ink-soft)] font-bold px-2">
          <ShieldCheck size={14} className="text-[color:var(--rotary-blue)]" />
          <span>Hub Board: Membri & Echipă</span>
        </div>
      </div>

      {/* Sub-view Content */}
      <Suspense fallback={<div className="h-48 rounded-[4px] bg-[color:var(--paper)] animate-pulse motion-reduce:animate-none" />}>
        {subtab === 'membri' && (
          <MembersView
            members={members}
            onUpdateMember={onUpdateMember}
            onMemberDeleted={onMemberDeleted}
            onAddMemberClick={onAddMemberClick}
            isAdmin={isAdmin}
            initialSearchTerm={membersViewSeed?.search}
            initialSelectedMemberId={membersViewSeed?.memberId}
            currentUserObj={currentUserObj}
          />
        )}
        {subtab === 'repartizare' && (
          <RepartizareView
            isAdmin={isAdmin}
            members={members}
            currentUserId={currentUserId}
          />
        )}
        {subtab === 'prezenta' && (
          <AttendanceView
            members={members}
            onUpdateMember={onUpdateMember}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            currentUserObj={currentUserObj}
            preselectedEventId={preselectedEventId}
          />
        )}
        {subtab === 'calendar' && (
          <EventsView
            isAdmin={isAdmin}
            members={members}
            currentUserId={currentUserId}
            currentUserObj={currentUserObj}
            onUpdateMember={onUpdateMember}
            onNavigateToAttendance={() => setSubtab('prezenta')}
          />
        )}
      </Suspense>
    </div>
  );
};
