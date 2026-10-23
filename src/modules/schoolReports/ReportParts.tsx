import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertCircle, Download, Printer } from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { canAccessPath } from '../../lib/teacherPrivacy';

export const REPORT_TABS: Array<{ label: string; to: string }> = [
  { label: 'Today', to: '/school-reports' },
  { label: 'Money', to: '/school-reports/money' },
  { label: 'Results', to: '/school-reports/results' },
  { label: 'Attendance', to: '/school-reports/attendance' },
];

/** Page frame for every school report: title, report tabs, print/PDF and spreadsheet download. */
export const ReportFrame: React.FC<{
  title: string;
  subtitle?: string;
  onDownload?: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, onDownload, children }) => {
  const { pathname } = useLocation();
  const { role } = useAuth();
  const tabs = REPORT_TABS.filter((t) => role && canAccessPath(role, t.to));
  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in duration-300 print:space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-primary">REPORTS</p>
          <h1 className="text-3xl font-extrabold text-ink mt-1">{title}</h1>
          {subtitle && <p className="text-base text-slate-600 mt-1">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-slate-300 bg-white font-bold text-ink hover:bg-slate-50">
            <Printer className="w-4 h-4" aria-hidden="true" /> Print or save as PDF
          </button>
          {onDownload && (
            <button type="button" onClick={onDownload} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-slate-300 bg-white font-bold text-ink hover:bg-slate-50">
              <Download className="w-4 h-4" aria-hidden="true" /> Download for Excel
            </button>
          )}
        </div>
      </div>
      <nav aria-label="Reports" className="flex flex-wrap gap-2 print:hidden">
        {tabs.length > 1 && tabs.map((t) => {
          const on = pathname === t.to;
          return (
            <Link key={t.to} to={t.to} aria-current={on ? 'page' : undefined}
              className={`inline-flex items-center min-h-11 px-4 rounded-full font-bold no-underline ${on ? 'bg-ink text-white' : 'bg-white border border-slate-300 text-ink hover:border-slate-400'}`}>
              {t.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
};

/** A big number with a plain comparison underneath; amber when it needs attention. */
export const BigNumber: React.FC<{
  label: string;
  value: string;
  note?: { text: string; tone: 'up' | 'down' | 'same' | 'plain' } | null;
  attention?: boolean;
  to?: string;
}> = ({ label, value, note, attention, to }) => {
  const toneClass = note?.tone === 'up' ? 'text-emerald-800' : note?.tone === 'down' ? 'text-orange-800' : 'text-slate-600';
  const body = (
    <>
      <div className={`text-sm font-semibold ${attention ? 'text-amber-900' : 'text-slate-600'}`}>{label}</div>
      <div className={`text-4xl font-extrabold leading-tight ${attention ? 'text-amber-950' : 'text-ink'}`}>{value}</div>
      {note && <div className={`text-sm font-bold ${attention ? 'text-amber-900' : toneClass}`}>{note.text}</div>}
    </>
  );
  const cls = `block rounded-2xl p-5 border no-underline ${attention ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`;
  return to ? <Link to={to} className={`${cls} hover:border-primary/50`}>{body}</Link> : <div className={cls}>{body}</div>;
};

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
