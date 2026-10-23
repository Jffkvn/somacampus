import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { changeWords, schoolReportsService, type AttendanceReport } from './schoolReportsService';
import { BigNumber, ReportError, ReportFrame, downloadCsv, pct } from './ReportParts';

const LOW_CLASS = 90;
const SHOW_CLASSES = 12;

function niceDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const AttendanceReportPage: React.FC = () => {
  const { schoolId } = useAuth();
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [report, setReport] = useState<AttendanceReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getAttendance(schoolId, range.from, range.to));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the attendance report.');
    }
  }, [schoolId, range.from, range.to]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Attendance"><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading attendance report..." />;

  const change = changeWords(report.rate, report.previousRate);
  const classes = [...report.byClass].sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101));
  const shown = showAll ? classes : classes.slice(0, SHOW_CLASSES);

  const download = () => downloadCsv(`attendance-${report.from}-to-${report.to}.csv`,
    ['Section', 'Name', 'Class', 'Attendance %', 'Days absent', 'Days recorded'],
    [
      ['Whole school', '', '', report.rate, '', ''],
      ...report.byClass.map((c) => ['By class', '', c.label, c.rate, '', c.recorded] as Array<string | number | null>),
      ...report.oftenAbsent.map((o) => ['Often absent', o.name, o.class, Math.round(100 - o.absentPct), o.absentDays, o.recordedDays] as Array<string | number | null>),
    ]);

  return (
    <ReportFrame title="Attendance" subtitle={`Whole school · ${niceDate(report.from)} to ${niceDate(report.to)}`} onDownload={download}>
      <form className="flex flex-wrap items-end gap-3 print:hidden" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setRange({ from: String(f.get('from') || '') || undefined, to: String(f.get('to') || '') || undefined });
      }}>
        <label className="flex flex-col text-sm font-bold text-ink">From
          <input name="from" type="date" defaultValue={report.from} className="mt-1 min-h-11 px-3 rounded-xl border border-slate-300 bg-white font-normal" />
        </label>
        <label className="flex flex-col text-sm font-bold text-ink">To
          <input name="to" type="date" defaultValue={report.to} className="mt-1 min-h-11 px-3 rounded-xl border border-slate-300 bg-white font-normal" />
        </label>
        <button type="submit" className="min-h-11 px-4 rounded-xl bg-primary text-white font-bold">Show</button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <BigNumber label="Attendance" value={pct(report.rate)}
          note={change ? { ...change, text: change.tone === 'same' ? 'same as the period before' : `${change.text} on the period before` } : { text: 'No earlier period to compare', tone: 'plain' }} />
        <BigNumber label="Often absent (10%+)" value={String(report.oftenAbsent.length)} attention={report.oftenAbsent.length > 0}
          note={{ text: report.oftenAbsent.length > 0 ? 'pupils, see below' : 'no pupils', tone: 'plain' }} />
        <BigNumber label="Late arrivals" value={String(report.lateCount)} note={{ text: 'marked late', tone: 'plain' }} />
        <BigNumber label="Registers taken on time" value={pct(report.registersOnTime)} note={{ text: 'by 8:30 am', tone: 'plain' }} />
      </div>

      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="byclass" className="flex-[1_1_480px] min-w-0 bg-white border border-slate-200 rounded-2xl px-6 py-5 flex flex-col gap-3">
          <h2 id="byclass" className="text-xl font-extrabold text-ink">By class</h2>
          {classes.length === 0 && <p className="text-slate-600">No registers taken in these dates.</p>}
          {shown.map((c) => {
            const low = c.rate != null && c.rate < LOW_CLASS;
            return (
              <div key={`${c.classId}:${c.streamId ?? ''}`} className={`flex items-center gap-3 ${low ? 'bg-amber-50 -mx-2.5 px-2.5 py-1.5 rounded-xl' : ''}`}>
                <span className="w-32 shrink-0 font-bold">{c.label}</span>
                <div className={`flex-1 h-3 rounded-full ${low ? 'bg-amber-100' : 'bg-slate-100'}`} aria-hidden="true">
                  <div className={`h-3 rounded-full ${low ? 'bg-amber-700' : 'bg-primary'}`} style={{ width: `${c.rate ?? 0}%` }} />
                </div>
                {c.rate == null
                  ? <span className="text-right text-sm text-slate-500 whitespace-nowrap">No registers</span>
                  : <span className={`w-12 text-right font-extrabold ${low ? 'text-orange-800' : ''}`}>{pct(c.rate)}</span>}
              </div>
            );
          })}
          {classes.length > SHOW_CLASSES && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start text-sm font-bold text-primary print:hidden">
              {showAll ? 'Show fewer' : `Show all ${classes.length} classes`}
            </button>
          )}
          {classes.length > 0 && <p className="text-sm text-slate-600">Lowest first. Classes under {LOW_CLASS}% are marked.</p>}
        </section>

        <section id="often-absent" aria-labelledby="often" className="flex-[1_1_380px] min-w-0 bg-white border border-slate-200 rounded-2xl px-6 py-5">
          <h2 id="often" className="text-xl font-extrabold text-ink mb-2">Often absent</h2>
          {report.oftenAbsent.length === 0 && <p className="text-slate-600">No pupil missed 10% or more of these days.</p>}
          {report.oftenAbsent.map((o, i) => (
            <div key={o.studentId} className={`flex justify-between gap-3 py-3 ${i < report.oftenAbsent.length - 1 ? 'border-b border-slate-100' : ''}`}>
              <span>
                <Link to={`/students/${o.studentId}`} className="font-bold text-primary">{o.name}</Link>
                <span className="text-[13px] text-slate-600"> · {o.class}</span>
              </span>
              <span className="font-extrabold text-red-800 whitespace-nowrap">{o.absentDays} day{o.absentDays === 1 ? '' : 's'} · {Math.round(o.absentPct)}%</span>
            </div>
          ))}
        </section>
      </div>
    </ReportFrame>
  );
};
