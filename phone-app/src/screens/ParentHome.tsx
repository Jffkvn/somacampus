import React from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  FileText,
  Megaphone,
  MessageCircle,
  Star,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { greetFirstName, toLocalYYYYMMDD } from '@/modules/teacher/scheduleUtils';
import { InstallCard } from '../InstallCard';
import { PopupsCard } from '../PopupsCard';
import { isDueAssignment, splitQuizzes, useChildOverview, useChildren, useLearnerQuizzes, useSchoolNews, useSelectedChild } from '../family';
import { ChildSwitcher, ErrorNote, LoadingCards, PageTitle, Panel, Ring, Section, dayLabel, firstName, money } from '../ui';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const todayIso = () => toLocalYYYYMMDD(new Date());

/** What today's register says about the child, in a parent's words. */
export function todayLine(name: string, records: Array<{ date: string; status: string }>): string {
  const today = records.find((r) => r.date?.slice(0, 10) === todayIso());
  if (!today) return `Today's register for ${name} is not taken yet`;
  switch (today.status) {
    case 'present':
      return `${name} is in school today`;
    case 'late':
      return `${name} arrived late today`;
    case 'absent':
      return `${name} is marked absent today`;
    case 'excused':
      return `${name} is excused today`;
    default:
      return `${name}: ${today.status} today`;
  }
}

const QUICK: Array<{ to: string; label: string; icon: LucideIcon; colour: string }> = [
  { to: '/parent/homework', label: 'Homework', icon: BookOpen, colour: '#F26B3A' },
  { to: '/parent/homework?show=marked', label: 'Marks', icon: Star, colour: '#C98F00' },
  { to: '/parent/attendance', label: 'Attendance', icon: CalendarCheck, colour: '#2E9D6A' },
  { to: '/parent/fees', label: 'Fees', icon: Wallet, colour: '#0F6B6B' },
  { to: '/parent/reports', label: 'Report card', icon: FileText, colour: '#3E7CB1' },
  { to: '/communication/messages', label: 'Messages', icon: MessageCircle, colour: '#8B5CC7' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, colour: '#F26B3A' },
  { to: '/communication/announcements', label: 'Notices', icon: Megaphone, colour: '#0F6B6B' },
];

export const ParentHome: React.FC = () => {
  const { schoolId, fullName } = useAuth();
  const kids = useChildren(schoolId);
  const child = useSelectedChild(kids.data);
  const overview = useChildOverview(schoolId, child?.studentId ?? null);
  const quizzes = useLearnerQuizzes(schoolId, child?.studentId ?? null);
  const news = useSchoolNews(schoolId);

  const name = child ? firstName(child.name) : '';
  const { toDo, done } = splitQuizzes(quizzes.data ?? []);
  const paperDue = (overview.data?.academic.assignments ?? []).filter((a) => isDueAssignment(a.submissionStatus));
  const latest = done[0];
  const attendance = overview.data?.attendance;
  const finance = overview.data?.finance;
  const notices = (news.data ?? []).filter((n) => !n.isExpired).slice(0, 5);

  return (
    <div className="space-y-6 phone-rise">
      <PageTitle eyebrow={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
        {greeting()}, {greetFirstName(fullName) || 'there'}
      </PageTitle>

      {notices.length > 0 && (
        <Section title="School news" action={<Link to="/communication/announcements" className="text-sm font-bold text-primary">See all</Link>}>
          <div className="phone-hscroll -mx-4 px-4 flex gap-3 overflow-x-auto pb-1">
            {notices.map((n, i) => (
              <Link
                key={n.id}
                to="/communication/announcements"
                className="phone-press shrink-0 w-64 rounded-[22px] p-4 text-white"
                style={{ background: ['#0F6B6B', '#F26B3A', '#2E9D6A', '#3E7CB1', '#8B5CC7'][i % 5] }}
              >
                <Megaphone className="w-5 h-5 opacity-90" aria-hidden="true" />
                <p className="mt-2 font-extrabold text-[17px] leading-snug line-clamp-2">{n.title}</p>
                <p className="mt-1 text-sm opacity-90 line-clamp-2">{n.body}</p>
                <p className="mt-2 text-xs font-semibold opacity-80">{dayLabel(n.publishedAt)}</p>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {kids.error && <ErrorNote>{kids.error}</ErrorNote>}
      {kids.data && kids.data.length === 0 && (
        <Panel>
          <p className="font-bold text-ink">No children are linked to your account yet</p>
          <p className="text-sm text-text-muted mt-1">Ask the school office to link your children to your phone number.</p>
        </Panel>
      )}
      {kids.data && <ChildSwitcher kids={kids.data} selectedId={child?.studentId ?? null} />}

      {child && !overview.data && !overview.error && <LoadingCards count={2} />}
      {overview.error && <ErrorNote>{overview.error}</ErrorNote>}

      {child && attendance && (
        <Link
          to="/parent/attendance"
          className="phone-press block rounded-[26px] p-5 text-white relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg,#1A8A84,#0F6B6B 55%,#0B5656)' }}
        >
          <div className="flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white/80">Today</p>
              <p className="text-xl font-extrabold leading-snug mt-0.5">{todayLine(name, attendance.recentRecords)}</p>
              <p className="text-sm text-white/80 mt-1">{child.class}</p>
              <span className="inline-flex items-center gap-1 mt-3 rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
                See attendance <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <Ring percent={attendance.percentage} size={84}>
              <span>
                <span className="block text-lg font-extrabold">{Math.round(attendance.percentage)}%</span>
                <span className="block text-[10px] font-semibold text-white/80">this term</span>
              </span>
            </Ring>
          </div>
        </Link>
      )}

      {child && overview.data && (
        <div className="grid grid-cols-2 gap-3">
          <Tile to="/parent/homework" icon={BookOpen} bg="#FDE8DF" fg="#C94A1A" value={`${toDo.length + paperDue.length} due`} label="Homework" />
          <Tile
            to="/parent/fees"
            icon={Wallet}
            bg="#DDF3EC"
            fg="#0F6B6B"
            value={finance ? (finance.balance > 0 ? money(finance.balance, finance.charges[0]?.currency) : 'Fully paid') : 'Fees'}
            label={finance ? 'Fee balance' : 'Ask the bursar'}
            small={!!finance && finance.balance > 0}
          />
          <Tile
            to="/parent/homework?show=marked"
            icon={Star}
            bg="#FFF3CC"
            fg="#9A5B00"
            value={latest?.attempt?.score != null && latest.attempt.maxScore ? `${latest.attempt.score}/${latest.attempt.maxScore}` : 'No marks yet'}
            label={latest ? `Latest mark · ${latest.quiz.title}` : 'Quiz marks show here'}
          />
          <Tile to="/communication/messages" icon={MessageCircle} bg="#E3EBEA" fg="#14323B" value="Teacher" label="Message the school" />
        </div>
      )}

      {child && toDo.length > 0 && (
        <Section title="Due soon" action={<Link to="/parent/homework" className="text-sm font-bold text-primary">See all</Link>}>
          <div className="phone-hscroll -mx-4 px-4 flex gap-3 overflow-x-auto pb-1">
            {toDo.slice(0, 5).map((q, i) => (
              <Link
                key={q.quiz.id}
                to={`/parent/quiz/${child.studentId}/${q.quiz.id}`}
                className="phone-press shrink-0 w-60 rounded-[24px] p-4 text-white flex flex-col gap-2"
                style={{ background: ['#F26B3A', '#2E9D6A', '#0F6B6B', '#3E7CB1'][i % 4] }}
              >
                <span className="text-[13px] font-bold text-white/90">{q.contextLabel}</span>
                <span className="text-lg font-extrabold leading-snug">{q.quiz.title}</span>
                <span className="text-[13px] font-semibold text-white/90">{q.quiz.dueDate ? `Due ${dayLabel(q.quiz.dueDate)}` : 'No due date'}</span>
                <span className="self-start mt-1 rounded-xl bg-white/20 px-3 py-2 text-[13.5px] font-extrabold">Start it with {name} →</span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <Section title="Quick access">
        <div className="grid grid-cols-4 gap-x-1.5 gap-y-4">
          {QUICK.map((q) => (
            <Link key={q.to} to={q.to} className="phone-press flex flex-col items-center gap-1.5 text-center text-xs font-semibold text-ink">
              <span className="w-14 h-14 rounded-[19px] bg-white grid place-items-center shadow-[0_1px_2px_rgba(20,50,59,.05),0_10px_30px_rgba(20,50,59,.07)]" style={{ color: q.colour }}>
                <q.icon className="w-6 h-6" aria-hidden="true" />
              </span>
              {q.label}
            </Link>
          ))}
        </div>
      </Section>

      <PopupsCard />
      <InstallCard />
    </div>
  );
};

const Tile: React.FC<{ to: string; icon: LucideIcon; bg: string; fg: string; value: string; label: string; small?: boolean }> = ({
  to,
  icon: Icon,
  bg,
  fg,
  value,
  label,
  small,
}) => (
  <Link to={to} className="phone-press rounded-[22px] p-3.5 flex flex-col gap-2.5 min-h-[118px]" style={{ background: bg, color: fg }}>
    <span className="w-9 h-9 rounded-xl bg-white/70 grid place-items-center">
      <Icon className="w-5 h-5" aria-hidden="true" />
    </span>
    <span className="min-w-0">
      <span className={`block font-extrabold tracking-tight ${small ? 'text-[17px]' : 'text-xl'}`}>{value}</span>
      <span className="block text-[12.5px] font-semibold opacity-80 truncate">{label}</span>
    </span>
  </Link>
);
