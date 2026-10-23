import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Inbox } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { greetFirstName } from '@/modules/teacher/scheduleUtils';
import { moneyShort, schoolReportsService, type TodayReport } from '@/modules/schoolReports/schoolReportsService';
import { attentionRows } from '@/modules/schoolReports/SchoolReportsTodayPage';
import { InstallCard } from '../InstallCard';
import { ErrorNote, LoadingCards, PageTitle, Panel, Ring, Section } from '../ui';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const LOW_DAY = 90;

/** The head's day on a phone: the Overview report as rings, bars and a short list. */
export const HeadToday: React.FC = () => {
  const { schoolId, fullName } = useAuth();
  const [report, setReport] = useState<TodayReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!schoolId) return;
    let active = true;
    schoolReportsService.getToday(schoolId)
      .then((r) => active && setReport(r))
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Today could not be loaded.'));
    return () => { active = false; };
  }, [schoolId]);

  if (error) return <div className="space-y-4"><PageTitle>Today</PageTitle><ErrorNote>{error}</ErrorNote></div>;
  if (!report) return <LoadingCards count={4} />;

  const lessons = report.lessonsThisWeek.scheduled > 0 ? Math.round((100 * report.lessonsThisWeek.recorded) / report.lessonsThisWeek.scheduled) : null;
  const waiting = report.waitingApproval.leave + report.waitingApproval.supplies;
  const rows = attentionRows(report).filter((r) => !/^(All taken|None|Nothing|0)$/.test(r.value) && r.label !== 'Waiting for your approval');

  return (
    <div className="space-y-6 phone-rise">
      <PageTitle eyebrow={new Date(`${report.today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
        {greeting()}, {greetFirstName(fullName) || 'there'}
      </PageTitle>

      <div className="rounded-[26px] bg-gradient-to-br from-primary to-primary-hover text-white p-5 shadow-[0_14px_34px_rgba(15,107,107,.28)]">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="flex flex-col items-center gap-2">
            <Ring percent={report.attendanceToday ?? 0} size={78} stroke={8}>
              <b className="text-lg">{report.attendanceToday == null ? '—' : `${Math.round(report.attendanceToday)}%`}</b>
            </Ring>
            <span className="text-xs font-bold text-white/85">Pupils in</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Ring percent={lessons ?? 0} size={78} stroke={8} color="#7FE0C2">
              <b className="text-lg">{lessons == null ? '—' : `${lessons}%`}</b>
            </Ring>
            <span className="text-xs font-bold text-white/85">Lessons recorded this week</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="w-[78px] h-[78px] rounded-full border-[8px] border-white/20 grid place-items-center">
              <b className="text-base leading-tight">{report.feesThisWeek == null ? '—' : moneyShort(report.feesThisWeek)}</b>
            </div>
            <span className="text-xs font-bold text-white/85">Fees in this week</span>
          </div>
        </div>
      </div>

      <Link to="/waiting" className="phone-press block">
        <Panel className="flex items-center gap-3.5">
          <span className={`w-12 h-12 rounded-2xl grid place-items-center shrink-0 ${waiting > 0 ? 'bg-[#FFF3CC] text-[#9A5B00]' : 'bg-success-tint text-success-text'}`}>
            <Inbox className="w-6 h-6" aria-hidden="true" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-bold text-ink">Waiting for you</span>
            <span className="block text-sm text-text-muted">{waiting === 0 ? 'Nothing waiting' : [report.waitingApproval.leave && `${report.waitingApproval.leave} leave`, report.waitingApproval.supplies && `${report.waitingApproval.supplies} supplies`].filter(Boolean).join(' · ')}</span>
          </span>
          {waiting > 0 && <span className="rounded-full bg-[var(--coral)] text-white text-sm font-extrabold min-w-7 h-7 px-2 grid place-items-center">{waiting}</span>}
          <ChevronRight className="w-5 h-5 text-text-muted" aria-hidden="true" />
        </Panel>
      </Link>

      {rows.length > 0 && (
        <Section title="Needs attention">
          <Panel className="py-1 divide-y divide-line/60">
            {rows.map((r) => (
              <div key={r.label} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold text-ink">{r.label}</span>
                  <span className={`font-extrabold ${r.urgent ? 'text-critical-text' : 'text-ink'}`}>{r.value}</span>
                </div>
                {r.detail && <p className={`text-sm mt-0.5 ${r.urgent ? 'text-critical-text' : 'text-text-muted'}`}>{r.detail}</p>}
              </div>
            ))}
          </Panel>
        </Section>
      )}

      <Section title="Attendance this week" action={<Link to="/school-reports/attendance" className="text-sm font-bold text-primary">Report</Link>}>
        <Panel>
          {report.week.every((d) => d.rate == null) ? (
            <p className="text-text-muted">No registers taken this week yet.</p>
          ) : (
            <div className="flex items-end gap-2.5 h-40">
              {report.week.map((d) => {
                const low = d.rate != null && d.rate < LOW_DAY;
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full">
                    <span className={`text-xs font-extrabold ${low ? 'text-[#9A5B00]' : 'text-ink'}`}>{d.rate == null ? '—' : `${Math.round(d.rate)}%`}</span>
                    <div className={`w-full rounded-xl bg-gradient-to-t ${d.rate == null ? 'from-slate-100 to-slate-100' : low ? 'from-amber-600 to-amber-400' : 'from-teal-700 to-teal-500'}`}
                      style={{ height: `${d.rate == null ? 6 : Math.max(6, d.rate)}%` }} aria-hidden="true" />
                    <span className="text-xs font-bold text-text-muted">{new Date(`${d.day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </Section>

      <Link to="/school-reports" className="phone-press block text-center font-bold text-primary">All reports</Link>
      <InstallCard />
    </div>
  );
};
