import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { changeWords, moneyShort, schoolReportsService, type TodayReport } from './schoolReportsService';
import { BigNumber, ReportError, ReportFrame, downloadCsv, pct } from './ReportParts';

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
export function attentionRows(r: TodayReport): Array<{ label: string; value: string; to?: string; urgent?: boolean }> {
  const rows: Array<{ label: string; value: string; to?: string; urgent?: boolean }> = [];
  const notTaken = r.registersNotTaken.length;
  rows.push({
    label: 'Registers not taken',
    value: notTaken === 0 ? 'All taken' : `${notTaken} · ${r.registersNotTaken.join(', ')}`,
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

  if (error) return <ReportFrame title="Today"><ReportError message={error} onRetry={load} /></ReportFrame>;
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
    ...rows.map((r) => [r.label, r.value] as [string, string]),
    ...report.week.map((d) => [`Attendance ${d.day}`, d.rate] as [string, number | null]),
  ]);

  return (
    <ReportFrame title={`Today at ${schoolName || 'school'}`} subtitle={longDate(report.today)} onDownload={download}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <BigNumber label="Pupils in today" value={pct(report.attendanceToday)} to="/school-reports/attendance"
          note={report.attendanceToday == null ? { text: 'No registers yet today', tone: 'plain' } : withNote(changeWords(report.attendanceToday, report.attendanceSameDayLastWeek), `last ${new Date(`${report.today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}`)} />
        {report.feesThisWeek != null && (
          <BigNumber label="Fees received this week" value={`UGX ${moneyShort(report.feesThisWeek)}`} to="/school-reports/money"
            note={withNote(changeWords(report.feesThisWeek, report.feesLastWeek, 'money'), 'last week')} />
        )}
        <BigNumber label="Lessons recorded this week" value={pct(lessonsNow)}
          note={lessonsNow == null ? { text: 'No lessons on the timetable', tone: 'plain' } : withNote(changeWords(lessonsNow, lessonsBefore), 'last week')} />
        <BigNumber label="Often absent (10%+ this term)" value={report.oftenAbsent == null ? '—' : String(report.oftenAbsent)}
          attention={(report.oftenAbsent ?? 0) > 0} to="/school-reports/attendance#often-absent"
          note={{ text: (report.oftenAbsent ?? 0) > 0 ? 'pupils, see the list' : 'no pupils', tone: 'plain' }} />
      </div>

      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="attention" className="flex-[1_1_520px] min-w-0 bg-white border border-slate-200 rounded-2xl px-6 py-5">
          <h2 id="attention" className="text-xl font-extrabold text-ink mb-2">Needs attention today</h2>
          {rows.map((r, i) => {
            const inner = (
              <>
                <span className="font-bold">{r.label}</span>
                <span className={`font-extrabold text-right ${r.urgent ? 'text-red-800' : ''}`}>{r.value}</span>
              </>
            );
            const cls = `flex justify-between gap-3 py-3.5 text-ink no-underline ${i < rows.length - 1 ? 'border-b border-slate-100' : ''}`;
            return r.to ? <Link key={r.label} to={r.to} className={`${cls} hover:text-primary`}>{inner}</Link> : <div key={r.label} className={cls}>{inner}</div>;
          })}
          {report.lowStock.length > 0 && (
            <p className="text-sm text-slate-600 pt-2">Low: {report.lowStock.map((s) => `${s.name} (${s.left}${s.unit ? ` ${s.unit}` : ''} left)`).join(', ')}</p>
          )}
        </section>

        <section aria-labelledby="week" className="flex-[1_1_380px] min-w-0 bg-white border border-slate-200 rounded-2xl px-6 py-5 flex flex-col gap-2.5">
          <h2 id="week" className="text-xl font-extrabold text-ink">Attendance this week</h2>
          {report.week.every((d) => d.rate == null) ? (
            <p className="text-slate-600">No registers taken this week yet.</p>
          ) : (
            <div className="flex items-end gap-3.5 h-40 pt-2">
              {report.week.map((d) => {
                const low = d.rate != null && d.rate < LOW_DAY;
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <div className={`w-full rounded-lg ${d.rate == null ? 'bg-slate-100' : low ? 'bg-amber-700' : 'bg-primary'}`}
                      style={{ height: `${d.rate == null ? 6 : Math.max(6, d.rate * 1.32)}px` }} aria-hidden="true" />
                    <span className="text-[13px] font-bold">{shortDay(d.day)} {pct(d.rate)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {lowDays.length > 0 && (
            <p className="text-sm text-slate-600">Low {lowDays.length === 1 ? 'day' : 'days'}: {lowDays.map((d) => `${shortDay(d.day)} ${pct(d.rate)}`).join(', ')}.</p>
          )}
        </section>
      </div>
    </ReportFrame>
  );
};
