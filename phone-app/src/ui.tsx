import React, { useEffect, useState } from 'react';
import type { ParentChildSummary } from '@/types/domain';
import { selectChild } from './family';

/** Large page title at the top of each screen. */
export const PageTitle: React.FC<{ eyebrow?: string; children: React.ReactNode; right?: React.ReactNode }> = ({ eyebrow, children, right }) => (
  <div className="flex items-end justify-between gap-3">
    <div className="min-w-0">
      {eyebrow && <p className="text-sm font-semibold text-text-muted">{eyebrow}</p>}
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight text-ink text-balance">{children}</h1>
    </div>
    {right}
  </div>
);

export const Section: React.FC<{ title: string; action?: React.ReactNode; children: React.ReactNode }> = ({ title, action, children }) => (
  <section className="space-y-3">
    <div className="flex items-baseline justify-between">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

export const Panel: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', ...rest }) => (
  <div className={`rounded-[22px] bg-white p-4 shadow-[0_1px_2px_rgba(20,50,59,.05),0_10px_30px_rgba(20,50,59,.07)] ${className}`} {...rest} />
);

/** A filling ring for percentages (attendance, homework done). */
export const Ring: React.FC<{ percent: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }> = ({
  percent,
  size = 80,
  stroke = 8,
  color = '#FFC83D',
  track = 'rgba(255,255,255,.2)',
  children,
}) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(Math.max(0, Math.min(100, percent))));
    return () => cancelAnimationFrame(id);
  }, [percent]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          className="phone-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
};

const CHILD_COLOURS = ['#F26B3A', '#E0A400', '#2E9D6A', '#3E7CB1'];
export const childColour = (index: number) => CHILD_COLOURS[index % CHILD_COLOURS.length];
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Brothers and sisters: switch child; every tab follows the choice. */
export const ChildSwitcher: React.FC<{ kids: ParentChildSummary[]; selectedId: string | null }> = ({ kids, selectedId }) => {
  if (kids.length < 2) return null;
  return (
    <div className="flex gap-2.5" role="tablist" aria-label="Choose a child">
      {kids.map((c, i) => {
        const on = c.studentId === selectedId;
        return (
          <button
            key={c.studentId}
            role="tab"
            aria-selected={on}
            onClick={() => selectChild(c.studentId)}
            className={`phone-press flex-1 min-w-0 flex items-center gap-2.5 rounded-2xl py-2 pl-2 pr-3 text-left border transition-all ${
              on ? 'bg-white border-transparent shadow-[0_10px_30px_rgba(20,50,59,.08)]' : 'border-line bg-transparent'
            }`}
          >
            <span className="w-9 h-9 rounded-full grid place-items-center text-white text-sm font-extrabold shrink-0" style={{ background: childColour(i) }}>
              {c.name.charAt(0)}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink truncate">{firstName(c.name)}</span>
              <span className="block text-xs text-text-muted truncate">{c.class}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
};

export const LoadingCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="space-y-3" aria-label="Loading">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="h-24 rounded-[22px] bg-white/70 animate-pulse" />
    ))}
  </div>
);

export const ErrorNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="alert" className="rounded-2xl bg-critical-tint text-critical-text px-4 py-3 text-sm font-semibold">
    {children}
  </p>
);

export const dayLabel = (iso: string | null | undefined) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';

export const money = (amount: number, currency = 'UGX') => `${currency} ${Math.round(amount).toLocaleString('en-US')}`;
