import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Megaphone, PieChart, Globe, Heart, Lightbulb } from 'lucide-react';

const NewsView = lazy(() => import('../views/NewsView').then(m => ({ default: m.NewsView })));
const IdeasView = lazy(() => import('../views/IdeasView').then(m => ({ default: m.IdeasView })));
const CommunityIdeasView = lazy(() => import('../views/CommunityIdeasView').then(m => ({ default: m.CommunityIdeasView })));
const KudosView = lazy(() => import('../views/KudosView').then(m => ({ default: m.KudosView })));
const SuggestionsView = lazy(() => import('../views/SuggestionsView').then(m => ({ default: m.SuggestionsView })));
const ProjectProposalsView = lazy(() => import('../views/ProjectProposalsView').then(m => ({ default: m.ProjectProposalsView })));

interface AdminCommunityHubProps {
  initialSubtab?: string;
  isAdmin: boolean;
  currentUserId: string;
  currentUsername: string;
  members: any[];
}

export const AdminCommunityHub: React.FC<AdminCommunityHubProps> = ({
  initialSubtab = 'stiri',
  isAdmin,
  currentUserId,
  currentUsername,
  members,
}) => {
  const [subtab, setSubtab] = useState<string>(initialSubtab);

  useEffect(() => {
    if (initialSubtab) {
      setSubtab(initialSubtab === 'forum' ? 'sugestii' : initialSubtab);
    }
  }, [initialSubtab]);

  const tabs = [
    { id: 'stiri', label: 'Știri & Publicare', icon: Megaphone },
    { id: 'idei', label: 'Sondaje', icon: PieChart },
    { id: 'comunitate', label: 'Idei Comunitate', icon: Globe },
    { id: 'kudos', label: 'Kudos', icon: Heart },
    { id: 'sugestii', label: 'Casetă Sugestii & Proiecte', icon: Lightbulb },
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
      </div>

      {/* Sub-view Content */}
      <Suspense fallback={<div className="h-48 rounded-[4px] bg-[color:var(--paper)] animate-pulse motion-reduce:animate-none" />}>
        {subtab === 'stiri' && (
          <NewsView
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            currentUsername={currentUsername}
          />
        )}
        {subtab === 'idei' && (
          <IdeasView
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            currentUsername={currentUsername}
          />
        )}
        {subtab === 'comunitate' && (
          <CommunityIdeasView
            isAdmin={isAdmin}
            currentUserId={currentUserId}
          />
        )}
        {subtab === 'kudos' && (
          <KudosView
            currentUserId={currentUserId}
            currentUsername={currentUsername}
            members={members}
          />
        )}
        {subtab === 'sugestii' && (
          <div className="space-y-8">
            <ProjectProposalsView
              isAdmin={isAdmin}
              currentUserId={currentUserId}
              currentUsername={currentUsername}
            />
            <SuggestionsView
              currentUserId={currentUserId}
              currentUsername={currentUsername}
              isAdmin={isAdmin}
              members={members}
            />
          </div>
        )}
      </Suspense>
    </div>
  );
};
