/**
 * Chart primitives for the budget dashboard.
 *
 * Hand-rolled (the project ships no charting library) and coloured entirely
 * from the dashboard accent variables, so both light and dark themes stay
 * legible without a second palette.
 */

import React from 'react';
import { formatRON } from './types';
import { MonthCashflow } from './selectors';

/** Categorical series colours, drawn from the shell's accent tokens. */
export const SERIES_COLORS = [
  'var(--adm-acc-blue)',
  'var(--adm-acc-emerald)',
  'var(--adm-acc-amber)',
  'var(--adm-acc-indigo)',
  'var(--adm-acc-pink)',
  'var(--adm-acc-teal)',
  'var(--adm-acc-rose)',
];

export interface Slice {
  label: string;
  value: number;
}

/**
 * Donut rendered with the r = 100/2π trick: the circumference is exactly 100,
 * so each arc's stroke-dasharray is just its percentage share.
 */
export const DonutChart: React.FC<{
  slices: Slice[];
  caption?: string;
  emptyLabel?: string;
}> = ({ slices, caption, emptyLabel = 'Fără date' }) => {
  const total = slices.reduce((acc, slice) => acc + slice.value, 0);

  if (total <= 0) {
    return (
      <div className="flex h-[190px] flex-col items-center justify-center gap-2">
        <div
          className="h-24 w-24 rounded-full"
          style={{ border: '6px solid var(--adm-border)', opacity: 0.6 }}
        />
        <span className="text-xs font-semibold" style={{ color: 'var(--adm-ink-faint)' }}>
          {emptyLabel}
        </span>
      </div>
    );
  }

  let cursor = 0;
  const arcs = slices.map((slice, index) => {
    const percent = (slice.value / total) * 100;
    const arc = {
      ...slice,
      percent,
      color: SERIES_COLORS[index % SERIES_COLORS.length],
      offset: -cursor,
    };
    cursor += percent;
    return arc;
  });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative h-[150px] w-[150px] shrink-0">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
          <circle
            cx="18"
            cy="18"
            r="15.9155"
            fill="transparent"
            stroke="var(--adm-border)"
            strokeWidth="3.2"
          />
          {arcs.map(arc => (
            <circle
              key={arc.label}
              cx="18"
              cy="18"
              r="15.9155"
              fill="transparent"
              stroke={arc.color}
              strokeWidth="3.2"
              strokeDasharray={`${arc.percent} ${100 - arc.percent}`}
              strokeDashoffset={arc.offset}
            >
              <title>{`${arc.label}: ${formatRON(arc.value)} RON (${arc.percent.toFixed(1)}%)`}</title>
            </circle>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="adm-editorial-number text-xl leading-none" style={{ color: 'var(--adm-ink)' }}>
            {formatRON(total)}
          </span>
          <span className="adm-meta-label mt-1">{caption ?? 'RON'}</span>
        </div>
      </div>

      <ul className="flex w-full min-w-0 flex-col gap-2.5">
        {arcs.map(arc => (
          <li key={arc.label} className="flex items-center gap-2.5 text-xs">
            <span className="h-2.5 w-2.5 shrink-0" style={{ background: arc.color, borderRadius: 1 }} />
            <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: 'var(--adm-ink-dim)' }}>
              {arc.label}
            </span>
            <span className="shrink-0 tabular-nums font-bold" style={{ color: 'var(--adm-ink)' }}>
              {arc.percent.toFixed(0)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export interface GroupedBar {
  label: string;
  span?: string;
  values: number[];
}

/** Grouped column chart with a shared scale and four horizontal gridlines. */
export const GroupedBarChart: React.FC<{
  groups: GroupedBar[];
  series: { label: string; color: string }[];
  height?: number;
}> = ({ groups, series, height = 280 }) => {
  const peak = Math.max(...groups.flatMap(group => group.values), 0);
  
  const calculateCleanScale = (maxVal: number) => {
    if (maxVal <= 0) return 500;
    const rawStep = maxVal / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const residual = rawStep / mag;
    let niceStep: number;
    if (residual <= 1) niceStep = 1 * mag;
    else if (residual <= 2) niceStep = 2 * mag;
    else if (residual <= 5) niceStep = 5 * mag;
    else niceStep = 10 * mag;
    return Math.max(Math.ceil(maxVal / niceStep) * niceStep, 100);
  };

  const scaleMax = calculateCleanScale(peak);
  const gridlines = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-4">
        {series.map(item => (
          <span key={item.label} className="flex items-center gap-2 text-xs font-semibold">
            <span className="h-3 w-3 rounded-[4px]" style={{ background: item.color }} />
            <span className="text-[color:var(--ink)]">{item.label}</span>
          </span>
        ))}
      </div>

      <div className="flex gap-3">
        {/* Y axis */}
        <div
          className="flex shrink-0 flex-col justify-between py-0 text-right pr-1 select-none font-[family-name:var(--font-ui)] tabular-nums"
          style={{ height, color: 'var(--adm-ink-faint)' }}
        >
          {gridlines.map(fraction => (
            <span key={fraction} className="text-[11px] font-bold tabular-nums leading-none">
              {formatRON(Math.round(scaleMax * fraction))}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-0 flex flex-col justify-between" style={{ height }}>
            {gridlines.map(fraction => (
              <span key={fraction} className="border-t border-[color:var(--line)]" />
            ))}
          </div>

          <div className="relative flex items-end justify-around gap-2 px-2" style={{ height }}>
            {groups.map(group => (
              <div key={group.label} className="flex h-full min-w-0 flex-1 items-end justify-center gap-2">
                {group.values.map((value, index) => {
                  const barHeight = scaleMax > 0 ? (value / scaleMax) * 100 : 0;
                  return (
                    <div
                      key={series[index]?.label ?? index}
                      className="group relative w-full max-w-[48px] min-w-[24px] transition-all duration-150 hover:brightness-110 flex flex-col justify-start items-center overflow-hidden"
                      style={{
                        height: `${barHeight}%`,
                        background: series[index]?.color,
                        minHeight: value > 0 ? 6 : 0,
                        borderRadius: '3px 3px 0 0',
                      }}
                    >
                      {barHeight >= 18 && (
                        <span className="text-[10px] font-bold text-white/95 font-[family-name:var(--font-ui)] tabular-nums mt-1 select-none">
                          {formatRON(value)}
                        </span>
                      )}
                      <span
                        className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-1 text-[11px] font-bold tabular-nums opacity-0 transition-opacity group-hover:opacity-100 z-20 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[3px] text-[color:var(--ink)]"
                      >
                        {formatRON(value)} RON
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="mt-2.5 flex justify-around gap-2 border-t border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)]">
            {groups.map(group => (
              <div key={group.label} className="flex min-w-0 flex-1 flex-col items-center pt-2">
                <span className="text-xs font-bold font-[family-name:var(--font-ui)] text-[color:var(--ink)]">
                  {group.label}
                </span>
                {group.span && (
                  <span className="text-[10px] font-medium text-[color:var(--ink-soft)] font-[family-name:var(--font-ui)] tabular-nums">
                    {group.span}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const MonthlyBarChart: React.FC<{
  months: MonthCashflow[];
  height?: number;
}> = ({ months, height = 310 }) => {
  // Determine highest monthly amount
  const peak = Math.max(...months.flatMap(m => [m.income, m.expense]), 0);

  // Clean tick-scale tailored to actual cashflow values
  const calculateCleanScale = (maxVal: number) => {
    if (maxVal <= 0) return 500;
    if (maxVal <= 250) return 250;
    if (maxVal <= 500) return 500;
    if (maxVal <= 1000) return 1000;
    if (maxVal <= 1250) return 1250;
    if (maxVal <= 1500) return 1500;
    if (maxVal <= 2000) return 2000;
    if (maxVal <= 2500) return 2500;
    if (maxVal <= 3000) return 3000;
    const rawStep = maxVal / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const residual = rawStep / mag;
    let niceStep: number;
    if (residual <= 1) niceStep = 1 * mag;
    else if (residual <= 2) niceStep = 2 * mag;
    else if (residual <= 5) niceStep = 5 * mag;
    else niceStep = 10 * mag;
    return Math.max(Math.ceil(maxVal / niceStep) * niceStep, 100);
  };

  const scaleMax = calculateCleanScale(peak);
  const gridFractions = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="w-full select-none">
      {/* Legend & Note */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-[color:var(--ok)] ring-2 ring-[color:var(--line)]" />
            <span className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
              Venituri Încasate
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-[color:var(--bad)] ring-2 ring-[color:var(--line)]" />
            <span className="text-xs font-bold text-[color:var(--ink)] font-[family-name:var(--font-ui)]">
              Cheltuieli Decontate
            </span>
          </div>
        </div>
        <div className="text-[11px] font-medium text-[color:var(--ink-soft)]">
          Plafon scală: <strong className="text-[color:var(--ink)] font-[family-name:var(--font-ui)] tabular-nums">{formatRON(scaleMax)} RON</strong>
        </div>
      </div>

      {/* Main Chart Canvas with Y-Axis */}
      <div className="flex gap-2 sm:gap-4 overflow-x-auto pb-2 no-scrollbar">
        {/* Y-Axis Column */}
        <div
          className="flex shrink-0 flex-col justify-between text-right font-[family-name:var(--font-ui)] tabular-nums pr-1 select-none"
          style={{ height }}
        >
          {gridFractions.map(f => (
            <div key={f} className="flex items-center justify-end h-4 -my-2">
              <span className="text-[11px] font-bold text-[color:var(--ink-soft)] tabular-nums">
                {formatRON(Math.round(scaleMax * f))}
              </span>
            </div>
          ))}
        </div>

        {/* Plotting Area with background styling */}
        <div className="relative min-w-[720px] flex-1">
          {/* Subtle Grid lines */}
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none" style={{ height }}>
            {gridFractions.map(f => (
              <div
                key={f}
                className="w-full border-t border-[color:var(--line)]"
              />
            ))}
          </div>

          {/* Month Columns & Bars Container */}
          <div className="relative flex items-end justify-between px-2" style={{ height }}>
            {months.map(m => {
              const incomeRatio = scaleMax > 0 ? m.income / scaleMax : 0;
              const expenseRatio = scaleMax > 0 ? m.expense / scaleMax : 0;

              const incomeHeightPx = Math.round(incomeRatio * height);
              const expenseHeightPx = Math.round(expenseRatio * height);

              const hasActivity = m.income > 0 || m.expense > 0;
              const isPositive = m.net >= 0;

              return (
                <div
                  key={m.key}
                  className="group relative flex h-full flex-1 flex-col justify-end items-center px-1"
                >
                  {/* Premium Floating Tooltip on Hover */}
                  <div
                    className="pointer-events-none absolute bottom-full mb-3 z-30 hidden group-hover:flex flex-col items-center whitespace-nowrap p-3 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_24%,transparent),0_14px_30px_-10px_rgba(16,29,52,0.5)] bg-[color:var(--paper-card)] border border-[color:var(--line)] rounded-[6px] animate-in fade-in duration-150"
                    style={{ minWidth: 150 }}
                  >
                    <span className="text-xs font-bold font-[family-name:var(--font-ui)] text-[color:var(--ink)]">
                      {m.label}
                    </span>
                    <div className="w-full mt-2 space-y-1 text-xs font-[family-name:var(--font-ui)] tabular-nums">
                      <div className="flex items-center justify-between gap-3 text-[color:var(--ok)]">
                        <span>Venituri:</span>
                        <strong className="font-bold">+{formatRON(m.income)} RON</strong>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[color:var(--bad)]">
                        <span>Cheltuieli:</span>
                        <strong className="font-bold">−{formatRON(m.expense)} RON</strong>
                      </div>
                    </div>
                    <div
                      className={`text-xs font-bold font-[family-name:var(--font-ui)] tabular-nums mt-2 pt-1.5 border-t border-[color:var(--line)] w-full flex items-center justify-between gap-2 ${
                        isPositive ? 'text-[color:var(--ok)]' : 'text-[color:var(--bad)]'
                      }`}
                    >
                      <span>Balanță lună:</span>
                      <strong>{isPositive ? '+' : ''}{formatRON(m.net)} RON</strong>
                    </div>
                  </div>

                  {/* Clean Single Label above the month columns */}
                  <div className="h-6 mb-1.5 flex items-center justify-center">
                    {hasActivity && (
                      <span
                        className={`text-[10px] font-bold font-[family-name:var(--font-ui)] tabular-nums px-1.5 py-0.5 rounded transition-all ${
                          isPositive
                            ? 'text-[color:var(--ok)] bg-[color:var(--paper)] border border-[color:var(--line)]'
                            : 'text-[color:var(--bad)] bg-[color:var(--paper)] border border-[color:var(--line)]'
                        }`}
                      >
                        {isPositive ? '+' : ''}{formatRON(m.net)}
                      </span>
                    )}
                  </div>

                  {/* Cele două bare: venituri și cheltuieli */}
                  <div className="flex items-end justify-center gap-1.5 w-full max-w-[48px]">
                    {/* Income Bar (Emerald) */}
                    <div
                      className="w-1/2 rounded-t-[4px] transition-colors duration-150 relative group-hover:opacity-90"
                      style={{
                        height: incomeHeightPx > 0 ? Math.max(incomeHeightPx, 6) : 0,
                        background: 'var(--ok)',
                      }}
                    />

                    {/* Expense Bar (Rose) */}
                    <div
                      className="w-1/2 rounded-t-[4px] transition-colors duration-150 relative group-hover:opacity-90"
                      style={{
                        height: expenseHeightPx > 0 ? Math.max(expenseHeightPx, 6) : 0,
                        background: 'var(--bad)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* X-Axis Month Baseline */}
          <div className="mt-3 flex justify-between px-2 border-t border-[color:var(--line)] pt-2.5">
            {months.map(m => (
              <div key={m.key} className="flex min-w-0 flex-1 flex-col items-center">
                <span className="text-xs font-bold font-[family-name:var(--font-ui)] text-[color:var(--ink)]">
                  {m.shortLabel}
                </span>
                <span className="text-[10px] font-medium font-[family-name:var(--font-ui)] tabular-nums text-[color:var(--ink-soft)]">
                  '{m.key.slice(2, 4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
