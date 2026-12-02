import React, { useState, useEffect, lazy, Suspense } from 'react';
import { PieChart, CreditCard, FileText, ShieldAlert } from 'lucide-react';

const BudgetView = lazy(() => import('../views/BudgetView').then(m => ({ default: m.BudgetView })));
const MasterAuditView = lazy(() => import('../views/MasterAuditView').then(m => ({ default: m.MasterAuditView })));

interface AdminFinanceHubProps {
  initialSubtab?: string;
  isAdmin: boolean;
  isTrezorierMaster?: boolean;
  currentUserObj: any;
  members: any[];
  onUpdateMember: (m: any) => void;
  ViewPaymentsComponent: React.ComponentType<any>;
  ViewReportsComponent: React.ComponentType<any>;
}

export const AdminFinanceHub: React.FC<AdminFinanceHubProps> = ({
  initialSubtab = 'buget',
  isAdmin,
  isTrezorierMaster = false,
  currentUserObj,
  members,
  onUpdateMember,
  ViewPaymentsComponent,
  ViewReportsComponent,
}) => {
  const [subtab, setSubtab] = useState<string>(initialSubtab);

  useEffect(() => {
    if (initialSubtab) {
      setSubtab(initialSubtab);
    }
  }, [initialSubtab]);

  const tabs = [
    { id: 'buget', label: 'Buget General', icon: PieChart },
    { id: 'istoric', label: 'Încasări Cotizații', icon: CreditCard },
    { id: 'rapoarte', label: 'Rapoarte Fiscale', icon: FileText },
    ...(isTrezorierMaster ? [{ id: 'audit', label: 'Audit Master', icon: ShieldAlert }] : []),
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
        {subtab === 'buget' && (
          <BudgetView
            isAdmin={isAdmin}
            currentUserObj={currentUserObj}
            members={members}
          />
        )}
        {subtab === 'istoric' && (
          <ViewPaymentsComponent
            members={members}
            onUpdateMember={onUpdateMember}
            isAdmin={isAdmin}
          />
        )}
        {subtab === 'rapoarte' && (
          <ViewReportsComponent
            members={members}
          />
        )}
        {subtab === 'audit' && isTrezorierMaster && (
          <MasterAuditView
            currentUserObj={currentUserObj}
            isAdmin={isAdmin}
            members={members}
          />
        )}
      </Suspense>
    </div>
  );
};
