import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { changeWords, moneyShort, schoolReportsService, type TodayReport } from './schoolReportsService';
import { Bell, BookOpen, CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck, Inbox, Package, Sun, UserX, Users, Wallet, type LucideIcon } from 'lucide-react';
import { BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv, pct } from './ReportParts';

const LOW_DAY = 90;

const lessonRate = (l: { scheduled: number; recorded: number }) =>
  l.scheduled > 0 ? Math.round((l.recorded / l.scheduled) * 100) : null;

function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

function shortDay(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' });
}

/** One plain line for each thing the principal should look at today. */
export function attentionRows(r: TodayReport): Array<{ label: string; value: string; detail?: string; to?: string; urgent?: boolean }> {
  const rows: Array<{ label: string; value: string; detail?: string; to?: string; urgent?: boolean }> = [];
  const notTaken = r.registersNotTaken.length;
  rows.push({
    label: 'Registers not taken',
    value: notTaken === 0 ? 'All taken' : String(notTaken),
    detail: notTaken === 0 ? undefined : r.registersNotTaken.join(', '),
    to: '/students/attendance',
    urgent: notTaken > 0,
  });
  const unrecorded = Math.max(0, r.lessonsThisWeek.scheduled - r.lessonsThisWeek.recorded);
  rows.push({ label: 'Lessons not recorded this week', value: String(unrecorded) });
  rows.push({
    label: 'Supplies running low',
    value: r.lowStock.length === 0 ? 'None' : `${r.lowStock.length} item${r.lowStock.length === 1 ? '' : 's'}`,
    to: '/administration/inventory',
  });
  const waiting = r.waitingApproval.leave + r.waitingApproval.supplies;
  const parts = [r.waitingApproval.leave > 0 && 'leave', r.waitingApproval.supplies > 0 && 'supplies'].filter(Boolean);
  rows.push({ label: 'Waiting for your approval', value: waiting === 0 ? 'Nothing' : `${waiting} · ${parts.join(', ')}`, to: '/administration/hr/approvals' });
  return rows;
}

export const SchoolReportsTodayPage: React.FC = () => {
  const { schoolId } = useAuth();
  const { name: schoolName } = useSchoolIdentity();
  const [report, setReport] = useState<TodayReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getToday(schoolId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load today’s report.');
    }
  }, [schoolId]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Today" icon={Sun}><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading today’s report..." />;

  const lessonsNow = lessonRate(report.lessonsThisWeek);
  const lessonsBefore = lessonRate(report.lessonsLastWeek);
  const rows = attentionRows(report);
  const lowDays = report.week.filter((d) => d.rate != null && d.rate < LOW_DAY);
  const withNote = (n: ReturnType<typeof changeWords>, when: string) => (n ? { ...n, text: n.tone === 'same' ? `same as ${when}` : `${n.text} on ${when}` } : null);

  const download = () => downloadCsv(`today-${report.today}.csv`, ['Item', 'Value'], [
    ['Date', report.today],
    ['Pupils in today (%)', report.attendanceToday],
    ['Same day last week (%)', report.attendanceSameDayLastWeek],
    ...(report.feesThisWeek != null ? [['Fees received this week (UGX)', report.feesThisWeek] as [string, number], ['Fees received last week (UGX)', report.feesLastWeek] as [string, number | null]] : []),
    ['Lessons recorded this week (%)', lessonsNow],
    ['Lessons recorded last week (%)', lessonsBefore],
    ['Pupils often absent (10%+)', report.oftenAbsent],
    ...rows.map((r) => [r.label, r.detail ? `${r.value}: ${r.detail}` : r.value] as [string, string]),
    ...report.week.map((d) => [`Attendance ${d.day}`, d.rate] as [string, number | null]),
  ]);

  const ROW_ICON: Record<string, LucideIcon> = {
    'Registers not taken': ClipboardCheck,
    'Lessons not recorded this week': BookOpen,
    'Supplies running low': Package,
    'Waiting for your approval': Inbox,
  };

  return (
    <ReportFrame title={`Today at ${schoolName || 'school'}`} subtitle={longDate(report.today)} icon={Sun} onDownload={download}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BigNumber label="Pupils in today" value={pct(report.attendanceToday)} to="/school-reports/attendance" icon={Users} accent="teal"
          note={report.attendanceToday == null ? { text: 'No registers yet today', tone: 'plain' } : withNote(changeWords(report.attendanceToday, report.attendanceSameDayLastWeek), `last ${new Date(`${report.today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}`)} />
        {report.feesThisWeek != null && (
          <BigNumber label="Fees received this week" value={`UGX ${moneyShort(report.feesThisWeek)}`} to="/school-reports/money" icon={Wallet} accent="emerald"
            note={withNote(changeWords(report.feesThisWeek, report.feesLastWeek, 'money'), 'last week')} />
        )}
        <BigNumber label="Lessons recorded this week" value={pct(lessonsNow)} icon={BookOpen} accent="violet"
          note={lessonsNow == null ? { text: 'No lessons on the timetable', tone: 'plain' } : withNote(changeWords(lessonsNow, lessonsBefore), 'last week')} />
        <BigNumber label="Often absent" value={report.oftenAbsent == null ? '—' : String(report.oftenAbsent)} icon={UserX} accent="sky"
          attention={(report.oftenAbsent ?? 0) > 0} to="/school-reports/attendance#often-absent"
          note={{ text: (report.oftenAbsent ?? 0) > 0 ? 'pupils missed 10%+ this term' : 'no pupils this term', tone: 'plain' }} />
      </div>

      <div className="flex flex-wrap gap-5">
        <ReportSection id="attention" title="Needs attention today" icon={Bell} accent="amber" className="flex-[1_1_520px]">
          <div className="space-y-2">
            {rows.map((r) => {
              const Icon = ROW_ICON[r.label] ?? Bell;
              const quiet = /^(All taken|None|Nothing|0)$/.test(r.value);
              const inner = (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${r.urgent ? 'bg-red-100 text-red-800' : quiet ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200/70 text-slate-700'}`}>
                      {quiet ? <CheckCircle2 className="w-5 h-5" aria-hidden="true" /> : <Icon className="w-5 h-5" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0">
                      <span className="font-bold block">{r.label}</span>
                      {r.detail && <span className={`text-sm block ${r.urgent ? 'text-red-800' : 'text-slate-600'}`}>{r.detail}</span>}
                    </span>
                  </span>
                  <span className="shrink-0 flex items-center gap-2">
                    <span className={`font-extrabold text-right ${r.urgent ? 'text-red-800' : quiet ? 'text-emerald-800' : ''}`}>{r.value}</span>
                    {r.to && <ChevronRight className="w-4 h-4 text-slate-400 print:hidden" aria-hidden="true" />}
                  </span>
                </>
              );
              const cls = `flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl text-ink no-underline ${r.urgent ? 'bg-red-50' : 'bg-slate-50'}`;
              return r.to
                ? <Link key={r.label} to={r.to} className={`${cls} hover:bg-slate-100`}>{inner}</Link>
                : <div key={r.label} className={cls}>{inner}</div>;
            })}
          </div>
          {report.lowStock.length > 0 && (
            <p className="text-sm text-slate-600 pt-3">Low: {report.lowStock.map((s) => `${s.name} (${s.left}${s.unit ? ` ${s.unit}` : ''} left)`).join(', ')}</p>
          )}
        </ReportSection>

        <ReportSection id="week" title="Attendance this week" icon={CalendarDays} accent="sky" className="flex-[1_1_380px] flex flex-col">
          {report.week.every((d) => d.rate == null) ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-8 rounded-2xl bg-slate-50">
              <CalendarDays className="w-8 h-8 text-slate-400" aria-hidden="true" />
              <p className="text-slate-600 font-semibold">No registers taken this week yet.</p>
            </div>
          ) : (
            <div className="flex items-end gap-3 h-48 pt-2">
              {report.week.map((d) => {
                const low = d.rate != null && d.rate < LOW_DAY;
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className={`text-sm font-extrabold ${low ? 'text-amber-800' : 'text-ink'}`}>{pct(d.rate)}</span>
                    <div className={`w-full rounded-xl bg-gradient-to-t ${d.rate == null ? 'from-slate-100 to-slate-100' : low ? 'from-amber-600 to-amber-400' : 'from-teal-700 to-teal-500'}`}
                      style={{ height: `${d.rate == null ? 6 : Math.max(6, d.rate * 1.3)}px` }} aria-hidden="true" />
                    <span className="text-[13px] font-bold text-slate-600">{shortDay(d.day)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {lowDays.length > 0 && (
            <p className="text-sm text-slate-600 mt-2">Low {lowDays.length === 1 ? 'day' : 'days'}: {lowDays.map((d) => `${shortDay(d.day)} ${pct(d.rate)}`).join(', ')}.</p>
          )}
        </ReportSection>
      </div>
    </ReportFrame>
  );
};
