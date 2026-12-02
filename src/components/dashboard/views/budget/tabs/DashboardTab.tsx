import React, { useState } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  HeartHandshake,
  Calendar,
  Layers,
  Receipt,
} from 'lucide-react';
import { DonutChart, GroupedBarChart, MonthlyBarChart } from '../charts';
import { KpiCard, Panel } from '../ui';
import {
  BudgetLine,
  Transaction,
  TreasuryPayment,
  formatRON,
} from '../types';
import {
  categoryBreakdown,
  computeKpis,
  monthlyCashflow,
  quarterlyCashflow,
} from '../selectors';

interface DashboardTabProps {
  transactions: Transaction[];
  duesPayments?: TreasuryPayment[];
  lines?: BudgetLine[];
  onSaveLine?: (line: BudgetLine, previous?: BudgetLine) => Promise<void>;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  transactions,
  duesPayments = [],
}) => {
  const [viewMode, setViewMode] = useState<'monthly' | 'quarterly'>('monthly');

  const kpis = computeKpis(transactions, duesPayments);
  const expenseSlices = categoryBreakdown(transactions, 'cheltuiala');
  const incomeSlices = categoryBreakdown(transactions, 'venit', duesPayments);
  const quarters = quarterlyCashflow(transactions, duesPayments);
  const months = monthlyCashflow(transactions, duesPayments);

  // Receipts and payments count
  const settledExpenseTxs = transactions.filter(t => t.status === 'platit' && t.type === 'cheltuiala');
  const receiptsCount = settledExpenseTxs.filter(t => Boolean(t.receiptImage || t.documentUrl)).length;

  const netResult = kpis.settledIncome - kpis.settledExpense;
  const isNetPositive = netResult >= 0;

  return (
    <div className="space-y-6 font-[family-name:var(--font-ui)]">
      {/* 1. 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Sold Curent Disponibil"
          value={formatRON(kpis.currentBalance)}
          emphasis
          accent={kpis.currentBalance >= 0 ? 'var(--adm-acc-emerald)' : 'var(--adm-acc-rose)'}
          icon={<Wallet className="h-5 w-5" />}
          hint={`În mapă curent: ${formatRON(kpis.initialBalance)} RON (cu tot cu cotizații) · Încasări directe: +${formatRON(kpis.directIncome)} RON · Plăți: −${formatRON(kpis.settledExpense)} RON`}
        />
        <KpiCard
          label="Total Venituri Mandat"
          value={`+${formatRON(kpis.settledIncome)}`}
          accent="var(--adm-acc-blue)"
          icon={<TrendingUp className="h-5 w-5" />}
          hint={`Cotizații: +${formatRON(kpis.duesIncome)} RON · Proiecte/Direct: +${formatRON(kpis.directIncome)} RON`}
        />
        <KpiCard
          label="Total Cheltuieli Decontate"
          value={`−${formatRON(kpis.settledExpense)}`}
          accent="var(--adm-acc-amber)"
          icon={<TrendingDown className="h-5 w-5" />}
          hint={`${settledExpenseTxs.length} plăți confirmate · ${receiptsCount} bonuri atașate`}
        />
        <KpiCard
          label="Profit Net / Fond Caritabil"
          value={`${isNetPositive ? '+' : ''}${formatRON(netResult)}`}
          accent={isNetPositive ? 'var(--adm-acc-emerald)' : 'var(--adm-acc-rose)'}
          icon={<HeartHandshake className="h-5 w-5" />}
          hint={
            kpis.charityRedirected > 0
              ? `Din care donații redirecționate: ${formatRON(kpis.charityRedirected)} RON`
              : 'Disponibil net generat în mandatul curent'
          }
        />
      </div>

      {/* 2. Central Section: Evidența Statisticilor pe Luni vs Trimestre */}
      <Panel
        title="Dinamica Financiară a Mandatului"
        subtitle="Analiza cashflow-ului pe luni și trimestre (Iunie 2026 → Mai 2027)"
        actions={
          <div className="flex items-center gap-1 rounded-[4px] p-0.5 bg-[color:var(--paper)] border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold font-[family-name:var(--font-ui)] rounded-[4px] transition-colors cursor-pointer ${
                viewMode === 'monthly'
                  ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Statistici pe Luni</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('quarterly')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold font-[family-name:var(--font-ui)] rounded-[4px] transition-colors cursor-pointer ${
                viewMode === 'quarterly'
                  ? 'bg-[color:var(--paper-card)] text-[color:var(--ink)] shadow-xs'
                  : 'text-[color:var(--ink-soft)] hover:text-[color:var(--ink)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Vedere Trimestre (Q1–Q4)</span>
            </button>
          </div>
        }
      >
        {viewMode === 'monthly' ? (
          <div className="space-y-6">
            <MonthlyBarChart months={months} height={290} />

            {/* Monthly Synthetic Table */}
            <div className="overflow-x-auto rounded-[4px] border border-[color:var(--line)]">
              <table className="w-full min-w-[620px] border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[color:var(--paper)] border-b border-[color:var(--line)] text-[color:var(--ink-soft)] font-bold font-[family-name:var(--font-ui)]">
                    <th className="px-3.5 py-2.5 text-left">Lună Mandat</th>
                    <th className="px-3 py-2.5 text-center">Operațiuni</th>
                    <th className="px-3.5 py-2.5 text-right">Venituri (RON)</th>
                    <th className="px-3.5 py-2.5 text-right">Cheltuieli (RON)</th>
                    <th className="px-3.5 py-2.5 text-right">Balanță / Profit Lunar</th>
                    <th className="px-3 py-2.5 text-center">Rată Economii</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--line)] font-[family-name:var(--font-ui)] tabular-nums">
                  {months.map(m => {
                    const isPositive = m.net >= 0;
                    return (
                      <tr
                        key={m.key}
                        className="hover:bg-[color:var(--paper)] transition-colors"
                      >
                        <td className="px-3.5 py-2.5 font-bold font-[family-name:var(--font-ui)] text-[color:var(--ink)]">
                          {m.label}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[color:var(--ink-soft)]">
                          {m.txCount > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[color:var(--paper)] text-[11px] font-bold">
                              <Receipt className="h-3 w-3 text-[color:var(--ink-soft)]" /> {m.txCount}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right text-[color:var(--ok)] font-semibold">
                          {m.income > 0 ? `+${formatRON(m.income)}` : '0'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right text-[color:var(--bad)] font-semibold">
                          {m.expense > 0 ? `−${formatRON(m.expense)}` : '0'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-[4px] text-xs ${
                              isPositive
                                ? 'bg-[color:var(--paper)] text-[color:var(--ok)]'
                                : 'bg-[color:var(--paper)] text-[color:var(--bad)]'
                            }`}
                          >
                            {isPositive ? '+' : ''}
                            {formatRON(m.net)} RON
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {m.income > 0 ? (
                            <span
                              className={`text-xs font-bold ${
                                m.savingsRate >= 0 ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'
                              }`}
                            >
                              {m.savingsRate}%
                            </span>
                          ) : (
                            <span className="text-[color:var(--ink-soft)] text-xs">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <GroupedBarChart
              groups={quarters.map(quarter => ({
                label: quarter.label,
                span: quarter.span,
                values: [quarter.income, quarter.expense],
              }))}
              series={[
                { label: 'Venituri / Încasări', color: 'var(--adm-acc-emerald)' },
                { label: 'Cheltuieli / Plăți', color: 'var(--adm-acc-rose)' },
              ]}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 font-[family-name:var(--font-ui)] tabular-nums">
              {quarters.map(q => {
                const qNet = q.income - q.expense;
                const isPos = qNet >= 0;
                return (
                  <div
                    key={q.label}
                    className="p-3 rounded-[4px] border border-[color:var(--line)] bg-[color:var(--paper)]"
                  >
                    <div className="flex items-center justify-between text-xs font-[family-name:var(--font-ui)] font-bold text-[color:var(--ink)]">
                      <span>{q.label}</span>
                      <span className="text-[color:var(--ink-soft)] font-normal">{q.span}</span>
                    </div>
                    <div className="mt-2 text-xs space-y-1">
                      <div className="flex justify-between text-[color:var(--ok)]">
                        <span>Încasat:</span>
                        <span className="font-bold">+{formatRON(q.income)}</span>
                      </div>
                      <div className="flex justify-between text-[color:var(--bad)]">
                        <span>Plătit:</span>
                        <span className="font-bold">−{formatRON(q.expense)}</span>
                      </div>
                      <div className="flex justify-between font-bold pt-1 border-t border-[color:var(--line)]">
                        <span>Net:</span>
                        <span className={isPos ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'}>
                          {isPos ? '+' : ''}{formatRON(qNet)} RON
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Panel>

      {/* 3. Lower Section: Distribuția pe Categorii */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Distribuția Cheltuielilor" subtitle="Pe categorii, sume plătite din casierie / cont">
          <DonutChart slices={expenseSlices} caption="Cheltuit" emptyLabel="Nicio cheltuială plătită" />
        </Panel>

        <Panel title="Surse de Venit" subtitle="Pe categorii, sume încasate (sponsorizări, donații, cotizații)">
          <DonutChart slices={incomeSlices} caption="Încasat" emptyLabel="Niciun venit încasat" />
        </Panel>
      </div>
    </div>
  );
};
