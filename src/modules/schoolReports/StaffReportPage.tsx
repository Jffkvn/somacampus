import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, BookOpen, Briefcase, CalendarOff, CheckCircle2, Coins, UserCheck, Users, Wallet } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { canAccessPath } from '../../lib/teacherPrivacy';
import { formatUGX } from '../payroll/calculations';
import { changeWords, moneyShort, schoolReportsService, type StaffReport } from './schoolReportsService';
import { Bar, BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv, pct } from './ReportParts';

const LOW_LESSONS = 80;
const SHOW_TEACHERS = 12;

const monthName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const ugx = (n: number) => `UGX ${moneyShort(n)}`;

export const StaffReportPage: React.FC = () => {
  const { schoolId, role } = useAuth();
  const [month, setMonth] = useState<string | undefined>();
  const [report, setReport] = useState<StaffReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getStaff(schoolId, month));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the staff report.');
    }
  }, [schoolId, month]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Staff" icon={Briefcase}><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading the staff report..." />;

  const can = (path: string) => !!role && canAccessPath(role, path);
  const onTime = changeWords(report.onTimeRate, report.previousOnTimeRate);
  const pay = changeWords(report.payrollMonth, report.payrollPreviousMonth, 'money');
  const feeShare = report.feesReceivedMonth > 0 && report.payrollMonth > 0 ? Math.round((100 * report.payrollMonth) / report.feesReceivedMonth) : null;
  const maxDept = Math.max(1, ...report.payrollByDepartment.map((d) => d.cost));
  const shown = showAll ? report.teachers : report.teachers.slice(0, SHOW_TEACHERS);
  const prevMonth = new Date(`${report.previousFrom}T12:00:00`).toLocaleDateString('en-GB', { month: 'long' });

  const download = () => downloadCsv(`staff-${report.from.slice(0, 7)}.csv`,
    ['Section', 'Name', 'Days present', 'School days', 'Days on leave', 'Late clock-ins', 'Lessons timetabled', 'Lessons recorded', 'Lessons recorded %', 'Registers on time %', 'Annual leave days left', 'Cost (UGX)'],
    [
      ...report.teachers.map((t) => ['Teacher', t.name, t.present, report.schoolDays, t.onLeave, t.late, t.scheduled, t.recorded, t.lessonRate, t.registersOnTime, t.leaveLeft, ''] as Array<string | number | null>),
      ...report.payrollByDepartment.map((d) => ['Payroll', d.department, '', '', '', '', '', '', '', '', '', d.cost] as Array<string | number | null>),
      ['Payroll', 'Total this month', '', '', '', '', '', '', '', '', '', report.payrollMonth],
    ]);

  return (
    <ReportFrame title={`Staff · ${monthName(report.from)}`}
      subtitle="For the principal, the school office and the bursar. Pay figures are never shown to other staff."
      icon={Briefcase} onDownload={download}>
      <label className="flex flex-col text-sm font-bold text-ink w-full sm:w-80 bg-white border border-slate-200 rounded-2xl px-5 py-4 shadow-sm print:hidden">Month
        <input type="month" value={report.from.slice(0, 7)} onChange={(e) => e.target.value && setMonth(`${e.target.value}-01`)}
          className="mt-1 min-h-11 px-3 rounded-xl border border-slate-300 bg-white font-normal" />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BigNumber label="Staff in today" value={`${report.staffInToday} of ${report.staffActive}`} icon={UserCheck} accent="teal"
          note={{ text: report.onLeaveToday.length > 0 ? `${report.onLeaveToday.length} on leave` : 'clocked in today', tone: 'plain' }} />
        <BigNumber label="Clocked in on time" value={pct(report.onTimeRate)} icon={AlarmClock} accent="sky"
          note={report.onTimeRate == null ? { text: 'No clock-ins this month', tone: 'plain' } : onTime ? { ...onTime, text: onTime.tone === 'same' ? `same as ${prevMonth}` : `${onTime.text} on ${prevMonth}` } : { text: 'by the first lesson', tone: 'plain' }} />
        <BigNumber label="Payroll this month" value={ugx(report.payrollMonth)} icon={Wallet} accent="violet"
          note={report.payrollMonth === 0 ? { text: 'Not approved yet', tone: 'plain' } : pay ? { ...pay, tone: 'plain', text: pay.tone === 'same' ? `same as ${prevMonth}` : `${pay.text} on ${prevMonth}` } : null} />
        <BigNumber label="Lessons not recorded" value={String(report.lessonsNotRecordedWeek)} icon={BookOpen} accent="rose" attention={report.lessonsNotRecordedWeek > 0}
          note={{ text: report.lessonsNotRecordedWeek > 0 ? `this week, by ${report.teachersBehindWeek} teacher${report.teachersBehindWeek === 1 ? '' : 's'}` : 'all recorded this week', tone: 'plain' }} />
      </div>

      <ReportSection id="teachers" title="Teachers this month" icon={Users} accent="teal">
        {report.teachers.length === 0 ? (
          <p className="text-slate-600">No active teachers.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[720px]">
              <thead>
                <tr className="text-sm text-slate-600 border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Teacher</th>
                  <th className="py-2 px-3 font-semibold">Days present</th>
                  <th className="py-2 px-3 font-semibold text-right">Late clock-ins</th>
                  <th className="py-2 px-3 font-semibold w-56">Lessons recorded</th>
                  <th className="py-2 px-3 font-semibold text-right">Registers on time</th>
                  <th className="py-2 pl-3 font-semibold text-right">Annual leave left</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => {
                  const low = t.lessonRate != null && t.lessonRate < LOW_LESSONS;
                  return (
                    <tr key={t.employeeId} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-3 pr-3">
                        {can('/staff') ? <Link to={`/staff/${t.employeeId}`} className="font-bold text-primary">{t.name}</Link> : <span className="font-bold">{t.name}</span>}
                      </td>
                      <td className="py-3 px-3">
                        {t.present} of {report.schoolDays}
                        {t.onLeave > 0 && <span className="ml-1.5 inline-block whitespace-nowrap text-xs font-bold text-sky-900 bg-sky-100 rounded-full px-2 py-0.5">{t.onLeave} on leave</span>}
                      </td>
                      <td className={`py-3 px-3 text-right font-bold ${t.late > 2 ? 'text-orange-800' : ''}`}>{t.late}</td>
                      <td className="py-3 px-3">
                        {t.scheduled === 0 ? <span className="text-sm text-slate-500">No lessons on the timetable</span> : (
                          <div className="flex items-center gap-2">
                            <Bar value={t.lessonRate} low={low} />
                            <span className={`w-12 text-right font-extrabold ${low ? 'text-orange-800' : ''}`}>{pct(t.lessonRate)}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">{pct(t.registersOnTime)}</td>
                      <td className="py-3 pl-3 text-right">{t.leaveLeft == null ? '—' : `${t.leaveLeft} day${t.leaveLeft === 1 ? '' : 's'}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {report.teachers.length > SHOW_TEACHERS && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-bold text-primary print:hidden">
            {showAll ? 'Show fewer' : `Show all ${report.teachers.length} teachers`}
          </button>
        )}
        <p className="text-sm text-slate-600 mt-2">
          Needs attention first. Late means clocked in after the day’s first lesson; lessons count from the published timetable, leave days left out; registers on time means by 8:30 am; annual leave left is worked out as on the HR page, after approved and pending requests.
        </p>
      </ReportSection>

      <div className="flex flex-wrap gap-5">
        <ReportSection id="pay" title="Payroll cost" icon={Coins} accent="violet" className="flex-[1_1_480px]">
          {report.payrollByDepartment.length === 0 ? (
            <p className="text-slate-600">No approved payroll for {monthName(report.from)} yet.</p>
          ) : (
            <div className="space-y-2.5">
              {report.payrollByDepartment.map((d) => (
                <div key={d.department} className="flex items-center gap-3">
                  <span className="w-32 shrink-0 font-bold">{d.department}<span className="block text-xs font-normal text-slate-600">{d.staff} staff</span></span>
                  <Bar value={(100 * d.cost) / maxDept} accent="violet" />
                  <span className="w-20 text-right font-extrabold">{moneyShort(d.cost)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 space-y-2">
            <div className="flex justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
              <span className="font-bold">Share of fees received this month</span>
              <span className="font-extrabold">{feeShare == null ? '—' : `${feeShare}%`}</span>
            </div>
            {report.payrollTerm != null && (
              <div className="flex justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                <span className="font-bold">This term so far</span>
                <span className="font-extrabold">{ugx(report.payrollTerm)}</span>
              </div>
            )}
          </div>
          <p className="text-sm text-slate-600 mt-2">Approved and finished payroll, with the school’s NSSF share.</p>
        </ReportSection>

        <ReportSection id="hr" title="Leave and advances" icon={CalendarOff} accent="sky" className="flex-[1_1_380px]">
          <div className="space-y-2">
            <div className="flex justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
              <span className="font-bold">On leave today</span>
              <span className="font-extrabold text-right">
                {report.onLeaveToday.length === 0 ? 'Nobody' : report.onLeaveToday.map((l) => `${l.name} · until ${shortDate(l.until)}`).join(', ')}
              </span>
            </div>
            {(() => {
              const inner = (
                <>
                  <span className="font-bold">Leave requests waiting</span>
                  <span className={`font-extrabold ${report.leaveWaiting > 0 ? 'text-amber-800' : ''}`}>{report.leaveWaiting}</span>
                </>
              );
              const cls = `flex justify-between gap-3 rounded-2xl px-4 py-3 text-ink no-underline ${report.leaveWaiting > 0 ? 'bg-amber-50' : 'bg-slate-50'}`;
              return can('/administration/hr/approvals')
                ? <Link to="/administration/hr/approvals" className={`${cls} hover:bg-slate-100`}>{inner}</Link>
                : <div className={cls}>{inner}</div>;
            })()}
            <div className="flex justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
              <span className="font-bold">Salary advances still owed</span>
              <span className="font-extrabold text-right">
                {report.advancesOwed.staff === 0
                  ? <span className="inline-flex items-center gap-1.5 text-emerald-800"><CheckCircle2 className="w-4 h-4" aria-hidden="true" /> None</span>
                  : `${report.advancesOwed.staff} staff · ${formatUGX(report.advancesOwed.amount)}`}
              </span>
            </div>
          </div>
        </ReportSection>
      </div>
    </ReportFrame>
  );
};
