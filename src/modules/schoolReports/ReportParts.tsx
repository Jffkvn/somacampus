import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Download, Printer, type LucideIcon } from 'lucide-react';

/** Colours for report tiles and sections; each report picks one per tile so a page reads at a glance. */
export type Accent = 'teal' | 'amber' | 'sky' | 'violet' | 'rose' | 'emerald';

const ACCENT: Record<Accent, { chip: string; bar: string; ring: string }> = {
  teal: { chip: 'bg-teal-100 text-teal-800', bar: 'from-teal-500 to-teal-700', ring: 'before:bg-teal-500' },
  amber: { chip: 'bg-amber-100 text-amber-800', bar: 'from-amber-400 to-amber-600', ring: 'before:bg-amber-500' },
  sky: { chip: 'bg-sky-100 text-sky-800', bar: 'from-sky-400 to-sky-600', ring: 'before:bg-sky-500' },
  violet: { chip: 'bg-violet-100 text-violet-800', bar: 'from-violet-400 to-violet-600', ring: 'before:bg-violet-500' },
  rose: { chip: 'bg-rose-100 text-rose-800', bar: 'from-rose-400 to-rose-600', ring: 'before:bg-rose-500' },
  emerald: { chip: 'bg-emerald-100 text-emerald-800', bar: 'from-emerald-400 to-emerald-600', ring: 'before:bg-emerald-500' },
};

/** Page frame for every school report: a coloured header band with print/PDF and spreadsheet download. */
export const ReportFrame: React.FC<{
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  onDownload?: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, icon: Icon, onDownload, children }) => (
  <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in duration-300 print:space-y-3">
    <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary-hover text-white px-6 py-6 sm:px-8 sm:py-7 print:bg-none print:text-ink print:px-0 print:py-0">
      <div aria-hidden="true" className="absolute -right-16 -top-20 w-64 h-64 rounded-full bg-white/10 print:hidden" />
      <div aria-hidden="true" className="absolute right-24 -bottom-24 w-48 h-48 rounded-full bg-white/5 print:hidden" />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          {Icon && (
            <span className="hidden sm:flex w-14 h-14 shrink-0 rounded-2xl bg-white/15 items-center justify-center print:hidden">
              <Icon className="w-7 h-7" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-wide text-white/75 print:text-primary">REPORTS</p>
            <h1 className="text-3xl font-extrabold mt-0.5">{title}</h1>
            {subtitle && <p className="text-base text-white/85 mt-1 print:text-slate-600">{subtitle}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-white/15 hover:bg-white/25 font-bold">
            <Printer className="w-4 h-4" aria-hidden="true" /> Print or save as PDF
          </button>
          {onDownload && (
            <button type="button" onClick={onDownload} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-white text-primary hover:bg-white/90 font-bold">
              <Download className="w-4 h-4" aria-hidden="true" /> Download for Excel
            </button>
          )}
        </div>
      </div>
    </header>
    {children}
  </div>
);

const NOTE_TONE = {
  up: 'bg-success-tint text-success-text',
  down: 'bg-orange-100 text-orange-900',
  same: 'bg-slate-100 text-slate-700',
  plain: '',
} as const;

/** A big number with an icon and a plain comparison underneath; amber when it needs attention. */
export const BigNumber: React.FC<{
  label: string;
  value: string;
  icon?: LucideIcon;
  accent?: Accent;
  note?: { text: string; tone: 'up' | 'down' | 'same' | 'plain' } | null;
  attention?: boolean;
  to?: string;
}> = ({ label, value, icon: Icon, accent = 'teal', note, attention, to }) => {
  const a = ACCENT[attention ? 'amber' : accent];
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className={`text-sm font-semibold ${attention ? 'text-amber-900' : 'text-slate-600'}`}>{label}</div>
        {Icon && (
          <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${a.chip}`}>
            <Icon className="w-5 h-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className={`text-4xl font-extrabold leading-tight mt-1 ${attention ? 'text-amber-950' : 'text-ink'}`}>{value}</div>
      {note && (
        note.tone === 'plain'
          ? <div className={`text-sm font-semibold mt-1 ${attention ? 'text-amber-900' : 'text-slate-600'}`}>{note.text}</div>
          : <span className={`inline-block mt-1.5 text-sm font-bold rounded-full px-2.5 py-0.5 ${NOTE_TONE[note.tone]}`}>{note.text}</span>
      )}
    </>
  );
  const cls = `relative block overflow-hidden rounded-2xl p-5 pt-6 border shadow-sm no-underline before:absolute before:inset-x-0 before:top-0 before:h-1.5 ${a.ring} ${attention ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`;
  return to
    ? <Link to={to} className={`${cls} hover:shadow-md hover:-translate-y-0.5 transition`}>{body}</Link>
    : <div className={cls}>{body}</div>;
};

/** A white report card with an icon and title. */
export const ReportSection: React.FC<{
  id: string;
  title: string;
  icon: LucideIcon;
  accent?: Accent;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ id, title, icon: Icon, accent = 'teal', aside, className = '', children }) => (
  <section id={`${id}-section`} aria-labelledby={id} className={`min-w-0 bg-white border border-slate-200 rounded-2xl px-6 py-5 shadow-sm ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h2 id={id} className="text-xl font-extrabold text-ink flex items-center gap-2.5">
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${ACCENT[accent].chip}`}>
          <Icon className="w-5 h-5" aria-hidden="true" />
        </span>
        {title}
      </h2>
      {aside}
    </div>
    {children}
  </section>
);

/** A rounded percentage bar; amber when low. */
export const Bar: React.FC<{ value: number | null; low?: boolean; accent?: Accent }> = ({ value, low, accent = 'teal' }) => (
  <div className={`flex-1 h-3 rounded-full ${low ? 'bg-amber-100' : 'bg-slate-100'}`} aria-hidden="true">
    <div className={`h-3 rounded-full bg-gradient-to-r ${ACCENT[low ? 'amber' : accent].bar}`} style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} />
  </div>
);

export const ReportError: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div className="space-y-3">
    <div role="alert" className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
    <button type="button" onClick={onRetry} className="min-h-11 px-4 rounded-xl border border-slate-300 bg-white font-bold">Try again</button>
  </div>
);

/** Save rows as a CSV file Excel opens. */
export function downloadCsv(fileName: string, header: string[], rows: Array<Array<string | number | null>>): void {
  const cell = (v: string | number | null) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export const pct = (n: number | null) => (n == null ? '—' : `${Math.round(n)}%`);
