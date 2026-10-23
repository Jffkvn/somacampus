import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { changeWords, schoolReportsService, type AttendanceReport } from './schoolReportsService';
import { AlarmClock, CalendarCheck, CheckCircle2, ClipboardCheck, School, UserX, Users } from 'lucide-react';
import { Bar, BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv, pct } from './ReportParts';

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

  if (error) return <ReportFrame title="Attendance" icon={CalendarCheck}><ReportError message={error} onRetry={load} /></ReportFrame>;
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

  const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <ReportFrame title="Attendance" subtitle={`Whole school · ${niceDate(report.from)} to ${niceDate(report.to)}`} icon={CalendarCheck} onDownload={download}>
      <form className="flex flex-wrap items-end gap-3 bg-white border border-slate-200 rounded-2xl px-5 py-4 shadow-sm print:hidden" onSubmit={(e) => {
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
        <button type="submit" className="min-h-11 px-5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold">Show these dates</button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BigNumber label="Attendance" value={pct(report.rate)} icon={Users} accent="teal"
          note={change ? { ...change, text: change.tone === 'same' ? 'same as the period before' : `${change.text} on the period before` } : { text: 'No earlier period to compare', tone: 'plain' }} />
        <BigNumber label="Often absent (10%+)" value={String(report.oftenAbsent.length)} icon={UserX} accent="rose" attention={report.oftenAbsent.length > 0}
          note={{ text: report.oftenAbsent.length > 0 ? 'pupils, see below' : 'no pupils', tone: 'plain' }} />
        <BigNumber label="Late arrivals" value={String(report.lateCount)} icon={AlarmClock} accent="violet" note={{ text: 'marked late', tone: 'plain' }} />
        <BigNumber label="Registers taken on time" value={pct(report.registersOnTime)} icon={ClipboardCheck} accent="sky" note={{ text: 'by 8:30 am', tone: 'plain' }} />
      </div>

      <div className="flex flex-wrap gap-5">
        <ReportSection id="byclass" title="By class" icon={School} accent="teal" className="flex-[1_1_480px] flex flex-col gap-3">
          {classes.length === 0 && <p className="text-slate-600">No registers taken in these dates.</p>}
          <div className="space-y-2.5">
            {shown.map((c) => {
              const low = c.rate != null && c.rate < LOW_CLASS;
              return (
                <div key={`${c.classId}:${c.streamId ?? ''}`} className={`flex items-center gap-3 rounded-xl px-2.5 py-1.5 ${low ? 'bg-amber-50' : ''}`}>
                  <span className="w-32 shrink-0 font-bold">{c.label}</span>
                  {c.rate == null ? (
                    <>
                      <div className="flex-1 h-3 rounded-full border border-dashed border-slate-300" aria-hidden="true" />
                      <span className="text-right text-sm text-slate-500 whitespace-nowrap">No registers</span>
                    </>
                  ) : (
                    <>
                      <Bar value={c.rate} low={low} />
                      <span className={`w-12 text-right font-extrabold ${low ? 'text-orange-800' : ''}`}>{pct(c.rate)}</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {classes.length > SHOW_CLASSES && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start text-sm font-bold text-primary print:hidden">
              {showAll ? 'Show fewer' : `Show all ${classes.length} classes`}
            </button>
          )}
          {classes.length > 0 && <p className="text-sm text-slate-600">Lowest first. Classes under {LOW_CLASS}% are marked.</p>}
        </ReportSection>

        <ReportSection id="often-absent" title="Often absent" icon={UserX} accent="rose" className="flex-[1_1_380px]">
          {report.oftenAbsent.length === 0 && (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-emerald-900 font-semibold">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" /> No pupil missed 10% or more of these days.
            </div>
          )}
          <div className="space-y-2">
            {report.oftenAbsent.map((o) => (
              <div key={o.studentId} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 shrink-0 rounded-full bg-rose-100 text-rose-800 text-sm font-extrabold flex items-center justify-center" aria-hidden="true">{initials(o.name)}</span>
                  <span className="min-w-0">
                    <Link to={`/students/${o.studentId}`} className="font-bold text-primary block truncate">{o.name}</Link>
                    <span className="text-[13px] text-slate-600">{o.class}</span>
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-extrabold text-red-800 whitespace-nowrap">{o.absentDays} day{o.absentDays === 1 ? '' : 's'} · {Math.round(o.absentPct)}%</span>
                  <span className="text-[13px] text-slate-600">of {o.recordedDays} recorded</span>
                </span>
              </div>
            ))}
          </div>
        </ReportSection>
      </div>
    </ReportFrame>
  );
};
