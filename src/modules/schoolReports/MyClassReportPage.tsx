import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, HelpCircle, Users } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { orderSchoolYears } from '../../lib/schoolYears';
import { schoolReportsService, type MyClassReport, type PupilStatus } from './schoolReportsService';
import { BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv, pct } from './ReportParts';
import { changeCell } from './ResultsReportPage';

const STATUS: Record<PupilStatus, { label: string; cls: string }> = {
  needs_help: { label: 'Needs help', cls: 'bg-red-100 text-red-900' },
  watch: { label: 'Watch', cls: 'bg-amber-100 text-amber-900' },
  on_track: { label: 'On track', cls: 'bg-success-tint text-success-text' },
  no_data: { label: 'No data yet', cls: 'bg-slate-100 text-slate-700' },
};

const toneChip = (tone: string) => (tone === 'up' ? 'bg-success-tint text-success-text' : tone === 'down' ? 'bg-orange-100 text-orange-900' : 'bg-slate-100 text-slate-700');
const keyOf = (classId: string | null, streamId: string | null) => `${classId ?? ''}:${streamId ?? ''}`;

export const MyClassReportPage: React.FC = () => {
  const { schoolId } = useAuth();
  const [choice, setChoice] = useState<{ classId: string; streamId: string | null } | null>(null);
  const [report, setReport] = useState<MyClassReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getMyClass(schoolId, choice?.classId, choice?.streamId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the class report.');
    }
  }, [schoolId, choice]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Class report" icon={Users}><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading the class report..." />;

  // School order by year; streams stay in the database's name order within a year.
  const options = orderSchoolYears(report.options.map((o) => ({ ...o, name: o.className })));
  const total = report.pupils.length;

  const download = () => downloadCsv(`class-report-${(report.label ?? 'class').replace(/\s+/g, '-').toLowerCase()}.csv`,
    ['Pupil', 'Attendance %', 'Homework handed in', 'Homework set', 'Average %', 'Last term %', 'Status'],
    report.pupils.map((p) => [p.name, p.attendance, p.homeworkDone, p.homeworkSet, p.average, p.previous, STATUS[p.status].label]));

  return (
    <ReportFrame title={report.label ? `Class report · ${report.label}` : 'Class report'}
      subtitle={report.label ? [report.classTeacher ? `${report.classTeacher} · class teacher` : null, `${total} pupil${total === 1 ? '' : 's'}`, 'this term so far'].filter(Boolean).join(' · ') : 'Choose a class to see each pupil.'}
      icon={Users} onDownload={report.label ? download : undefined}>
      {report.canChoose && (
        <label className="flex flex-col text-sm font-bold text-ink w-full sm:w-80 bg-white border border-slate-200 rounded-2xl px-5 py-4 shadow-sm print:hidden">Class
          <select value={keyOf(report.classId, report.streamId)}
            onChange={(e) => {
              const o = report.options.find((x) => keyOf(x.classId, x.streamId) === e.target.value);
              if (o) setChoice({ classId: o.classId, streamId: o.streamId });
            }}
            className="mt-1 min-h-11 px-3 rounded-xl border border-slate-300 bg-white font-normal">
            {!report.classId && <option value=":">Choose a class</option>}
            {options.map((o) => <option key={keyOf(o.classId, o.streamId)} value={keyOf(o.classId, o.streamId)}>{o.label}</option>)}
          </select>
        </label>
      )}

      {report.label && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <BigNumber label="On track" value={String(report.counts.onTrack)} icon={CheckCircle2} accent="emerald" note={{ text: `of ${total} pupils`, tone: 'plain' }} />
            <BigNumber label="Watch" value={String(report.counts.watch)} icon={Eye} accent="amber" note={{ text: 'keep an eye on', tone: 'plain' }} />
            <BigNumber label="Needs help" value={String(report.counts.needsHelp)} icon={AlertTriangle} accent="rose" attention={report.counts.needsHelp > 0}
              note={{ text: report.counts.needsHelp > 0 ? 'a word with home may help' : 'nobody right now', tone: 'plain' }} />
          </div>

          <ReportSection id="pupils" title="Pupils" icon={Users} accent="teal">
            {total === 0 ? (
              <p className="text-slate-600">No pupils in this class.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[680px]">
                  <thead>
                    <tr className="text-sm text-slate-600 border-b border-slate-200">
                      <th className="py-2 pr-3 font-semibold">Pupil</th>
                      <th className="py-2 px-3 font-semibold text-right">Attendance</th>
                      <th className="py-2 px-3 font-semibold text-right">Homework handed in</th>
                      <th className="py-2 px-3 font-semibold text-right">Average</th>
                      <th className="py-2 px-3 font-semibold">Change</th>
                      <th className="py-2 pl-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pupils.map((p) => {
                      const c = changeCell(p.average, p.previous);
                      const st = STATUS[p.status];
                      return (
                        <tr key={p.studentId} className={`border-b border-slate-100 ${p.status === 'needs_help' ? 'bg-red-50/60' : 'hover:bg-slate-50'}`}>
                          <td className="py-3 pr-3"><Link to={`/students/${p.studentId}`} className="font-bold text-primary">{p.name}</Link></td>
                          <td className={`py-3 px-3 text-right ${p.recordedDays >= 5 && p.attendance != null && p.attendance < 90 ? 'font-bold text-orange-800' : ''}`}>
                            {pct(p.attendance)}
                            {p.recordedDays > 0 && <span className="block text-xs font-normal text-slate-500">{p.recordedDays} day{p.recordedDays === 1 ? '' : 's'}</span>}
                          </td>
                          <td className="py-3 px-3 text-right">{p.homeworkSet === 0 ? '—' : `${p.homeworkDone} of ${p.homeworkSet}`}</td>
                          <td className="py-3 px-3 text-right font-extrabold">{pct(p.average)}</td>
                          <td className="py-3 px-3"><span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-bold ${toneChip(c.tone)}`}>{c.text}</span></td>
                          <td className="py-3 pl-3"><span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-bold ${st.cls}`}>{st.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </ReportSection>

          <div className="flex items-start gap-3 rounded-2xl bg-white border border-slate-200 px-5 py-4 text-sm text-slate-600 shadow-sm">
            <HelpCircle className="w-5 h-5 shrink-0 text-primary mt-0.5" aria-hidden="true" />
            <p>
              <span className="font-bold text-ink">How the status is set.</span> Needs help: average under 50%, attendance under 85%, or the average fell 10 points or more since last term.
              Watch: average under 60%, attendance under 90%, the average fell 5 points or more, or under three-quarters of homework handed in. Attendance counts once a pupil has 5 recorded days. Marks are the same as on report cards.
            </p>
          </div>
        </>
      )}
    </ReportFrame>
  );
};
