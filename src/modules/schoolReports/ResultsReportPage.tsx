import React, { useCallback, useEffect, useState } from 'react';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { orderSchoolYears } from '../../lib/schoolYears';
import { changeWords, schoolReportsService, type ResultsReport } from './schoolReportsService';
import { AlertTriangle, Award, BookMarked, GraduationCap, Layers, NotebookPen, TrendingUp } from 'lucide-react';
import { Bar, BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv, pct } from './ReportParts';

const LOW_SUBJECT = 50;

function niceDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const diff = (now: number | null, before: number | null) => (now == null || before == null ? null : Math.round((now - before) * 10) / 10);

/** "↑ 7", "↓ 4", "same", or "new" when there is nothing to compare with. */
export function changeCell(now: number | null, before: number | null): { text: string; tone: 'up' | 'down' | 'same' | 'plain' } {
  const d = diff(now, before);
  if (d == null) return { text: now == null ? '—' : 'new', tone: 'plain' };
  if (d === 0) return { text: 'same', tone: 'same' };
  return { text: `${d > 0 ? '↑' : '↓'} ${Math.abs(d)}`, tone: d > 0 ? 'up' : 'down' };
}

/** The subject that rose most and the one that needs attention (fell most, else the lowest average). */
export function subjectHighlights(r: ResultsReport): { best: ResultsReport['bySubject'][number] | null; worst: ResultsReport['bySubject'][number] | null; compared: boolean } {
  const withAvg = r.bySubject.filter((s) => s.average != null);
  const compared = withAvg.filter((s) => s.previous != null);
  if (compared.length > 0) {
    const sorted = [...compared].sort((a, b) => diff(b.average, b.previous)! - diff(a.average, a.previous)!);
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    return { best: diff(best.average, best.previous)! > 0 ? best : null, worst: diff(worst.average, worst.previous)! < 0 ? worst : null, compared: true };
  }
  const sorted = [...withAvg].sort((a, b) => b.average! - a.average!);
  return { best: sorted[0] ?? null, worst: sorted.length > 1 ? sorted[sorted.length - 1] : null, compared: false };
}

const toneChip = (tone: string) => (tone === 'up' ? 'bg-success-tint text-success-text' : tone === 'down' ? 'bg-orange-100 text-orange-900' : 'bg-slate-100 text-slate-700');

export const ResultsReportPage: React.FC = () => {
  const { schoolId } = useAuth();
  const [classId, setClassId] = useState<string | null>(null);
  const [report, setReport] = useState<ResultsReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getResults(schoolId, classId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the results report.');
    }
  }, [schoolId, classId]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Results" icon={GraduationCap}><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading the results report..." />;

  const className = report.classes.find((c) => c.id === report.classId)?.name;
  const change = changeWords(report.average, report.previousAverage);
  const { best, worst, compared } = subjectHighlights(report);

  const download = () => downloadCsv(`results-${className ? className.replace(/\s+/g, '-').toLowerCase() : 'whole-school'}-${report.from}-to-${report.to}.csv`,
    ['Section', 'Name', 'Average %', 'Before %', 'Change', 'Pupils', 'Marks', 'Teachers'],
    [
      [className ?? 'Whole school', '', report.average, report.previousAverage, diff(report.average, report.previousAverage), '', report.marks, ''],
      ...report.bySubject.map((s) => ['Subject', s.name, s.average, s.previous, diff(s.average, s.previous), s.pupils, s.marks, s.teachers.join('; ')] as Array<string | number | null>),
      ...report.byGroup.map((g) => ['Stream', g.label, g.average, g.previous, diff(g.average, g.previous), '', '', ''] as Array<string | number | null>),
    ]);

  return (
    <ReportFrame title="Results"
      subtitle={`${className ?? 'Whole school'} · ${niceDate(report.from)} to ${niceDate(report.to)}, compared with ${niceDate(report.previousFrom)} to ${niceDate(report.previousTo)}`}
      icon={GraduationCap} onDownload={download}>
      <label className="flex flex-col text-sm font-bold text-ink w-full sm:w-80 bg-white border border-slate-200 rounded-2xl px-5 py-4 shadow-sm print:hidden">Class
        <select value={classId ?? ''} onChange={(e) => setClassId(e.target.value || null)}
          className="mt-1 min-h-11 px-3 rounded-xl border border-slate-300 bg-white font-normal">
          <option value="">Whole school</option>
          {orderSchoolYears(report.classes).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>

      {report.marks === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-10 shadow-sm flex flex-col items-center text-center gap-3">
          <span className="w-14 h-14 rounded-2xl bg-violet-100 text-violet-800 flex items-center justify-center"><NotebookPen className="w-7 h-7" aria-hidden="true" /></span>
          <p className="text-slate-600 max-w-md">No marks recorded in these dates yet. Exams, quizzes and marked homework appear here once teachers mark them.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <BigNumber label={className ? 'Class average' : 'School average'} value={pct(report.average)} icon={GraduationCap} accent="teal"
              note={change ? { ...change, text: change.tone === 'same' ? 'same as before' : `${change.text} on before` } : { text: 'Nothing earlier to compare', tone: 'plain' }} />
            <BigNumber label="Pupils who improved" icon={TrendingUp} accent="emerald" value={report.pupilsCompared > 0 ? `${report.pupilsImproved} of ${report.pupilsCompared}` : '—'}
              note={{ text: report.pupilsCompared > 0 ? `${report.pupilsWentDown} went down` : 'No pupil has marks in both periods', tone: 'plain' }} />
            <BigNumber label={compared ? 'Most improved subject' : 'Strongest subject'} value={best?.name ?? '—'} icon={Award} accent="violet"
              note={best ? (compared ? changeCell(best.average, best.previous) : { text: pct(best.average), tone: 'plain' }) : { text: compared ? 'No subject went up' : 'Only one subject marked', tone: 'plain' }} />
            <BigNumber label="Needs attention" value={worst?.name ?? '—'} icon={AlertTriangle} accent="sky" attention={!!worst}
              note={worst ? (compared ? changeCell(worst.average, worst.previous) : { text: pct(worst.average), tone: 'plain' }) : { text: compared ? 'No subject went down' : 'Only one subject marked', tone: 'plain' }} />
          </div>

          <ReportSection id="subjects" title="By subject" icon={BookMarked} accent="violet">
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[620px]">
                <thead>
                  <tr className="text-sm text-slate-600 border-b border-slate-200">
                    <th className="py-2 pr-3 font-semibold">Subject</th>
                    <th className="py-2 px-3 font-semibold w-64">Average</th>
                    <th className="py-2 px-3 font-semibold">Change</th>
                    <th className="py-2 px-3 font-semibold text-right">Marks</th>
                    <th className="py-2 pl-3 font-semibold">Teacher</th>
                  </tr>
                </thead>
                <tbody>
                  {report.bySubject.map((s) => {
                    const low = s.average != null && s.average < LOW_SUBJECT;
                    const c = changeCell(s.average, s.previous);
                    return (
                      <tr key={s.subjectId} className="border-b border-slate-100">
                        <td className="py-3 pr-3 font-bold">{s.name}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <Bar value={s.average} low={low} accent="violet" />
                            <span className="w-12 text-right font-extrabold">{pct(s.average)}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3"><span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-bold ${toneChip(c.tone)}`}>{c.text}</span></td>
                        <td className="py-3 px-3 text-right">{s.marks}</td>
                        <td className="py-3 pl-3 text-sm">
                          {s.teachers.length === 0 ? '—' : s.teachers.length <= 2 ? s.teachers.join(', ') : `${s.teachers.slice(0, 2).join(', ')} and ${s.teachers.length - 2} more`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-slate-600 mt-2">From exams, quizzes and marked homework, the same marks as report cards.</p>
          </ReportSection>

          <ReportSection id="streams" title={className ? 'Streams side by side' : 'By class'} icon={Layers} accent="teal">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {report.byGroup.map((g) => {
                const c = changeCell(g.average, g.previous);
                return (
                  <div key={`${g.classId}:${g.streamId ?? ''}`} className="rounded-2xl bg-slate-50 px-4 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{g.label}</span>
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-bold ${toneChip(c.tone)}`}>{c.text}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <Bar value={g.average} low={g.average != null && g.average < LOW_SUBJECT} />
                      <span className="w-12 text-right text-lg font-extrabold">{pct(g.average)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-sm text-slate-600 pt-3">Classes with no marks in these dates are not listed.</p>
          </ReportSection>
        </>
      )}
    </ReportFrame>
  );
};
