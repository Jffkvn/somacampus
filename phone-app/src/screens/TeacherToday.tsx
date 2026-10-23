import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BookOpen, Check, ChevronRight, Clock, ClipboardList, Mic, Send } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { greetFirstName, toLocalYYYYMMDD } from '@/modules/teacher/scheduleUtils';
import { teacherService } from '@/modules/teacher/teacherService';
import type { TimetableEntry } from '@/types/domain';
import { useOnline } from '../usePhoneApp';
import { itemTitle, useOutbox } from '../outbox';
import { useTeacherDay } from '../staffDay';
import { InstallCard } from '../InstallCard';
import { ErrorNote, LoadingCards, PageTitle, Panel, Ring, Section } from '../ui';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const timeLabel = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? ' am' : ' pm'}`;
};
export const lessonLink = (e: { classId: string; id: string }) => `/teaching/classes/${e.classId}/lessons/${e.id}`;

export type LessonState = 'done' | 'now' | 'need' | 'next' | 'later' | 'waiting';

/** Where each of today's lessons stands, at a given time. */
export function lessonStates(schedule: TimetableEntry[], completed: string[], waiting: string[], at: string): Map<string, LessonState> {
  const done = new Set(completed);
  const onPhone = new Set(waiting);
  const out = new Map<string, LessonState>();
  let nextGiven = false;
  for (const e of [...schedule].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    if (done.has(e.id)) out.set(e.id, 'done');
    else if (onPhone.has(e.id)) out.set(e.id, 'waiting');
    else if (e.startTime <= at && at < e.endTime) out.set(e.id, 'now');
    else if (e.endTime <= at) out.set(e.id, 'need');
    else if (!nextGiven) { out.set(e.id, 'next'); nextGiven = true; }
    else out.set(e.id, 'later');
  }
  return out;
}

const PILL: Record<LessonState, { text: string; cls: string } | null> = {
  done: { text: 'Recorded', cls: 'bg-success-tint text-success-text' },
  waiting: { text: 'On this phone', cls: 'bg-warning-tint text-warning-text' },
  need: { text: 'Note needed', cls: 'bg-warning-tint text-warning-text' },
  now: { text: 'Now', cls: 'bg-primary text-white' },
  next: { text: 'Next', cls: 'bg-slate-100 text-slate-700' },
  later: null,
};

/** "Slide to clock in": drag the knob to the end, or press Enter on it. */
const ClockInSlider: React.FC<{ onDone: () => void; busy: boolean }> = ({ onDone, busy }) => {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const drag = useRef<{ start: number; max: number } | null>(null);
  const finish = () => {
    const d = drag.current;
    drag.current = null;
    if (d && x >= d.max * 0.85) { setX(d.max); onDone(); } else setX(0);
  };
  return (
    <div ref={track} role="group" aria-label="Clock in"
      className="relative h-16 rounded-full bg-primary/10 overflow-hidden select-none touch-none">
      <div className="absolute inset-y-0 left-0 bg-primary/20 rounded-full" style={{ width: x + 64 }} aria-hidden="true" />
      <div className="absolute inset-0 grid place-items-center text-primary font-bold">{busy ? 'Clocking in…' : 'Slide to clock in'}</div>
      <button
        type="button"
        disabled={busy}
        aria-label="Clock in. Slide right, or press Enter"
        className="absolute top-1 left-1 w-14 h-14 rounded-full bg-primary text-white grid place-items-center shadow-lg"
        style={{ transform: `translateX(${x}px)`, transition: drag.current ? 'none' : 'transform .35s cubic-bezier(.32,.72,0,1)' }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDone(); } }}
        onPointerDown={(e) => {
          const max = (track.current?.clientWidth ?? 300) - 64;
          drag.current = { start: e.clientX - x, max };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => { const d = drag.current; if (d) setX(Math.max(0, Math.min(d.max, e.clientX - d.start))); }}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        <ChevronRight className="w-6 h-6" aria-hidden="true" />
      </button>
    </div>
  );
};

export const TeacherToday: React.FC = () => {
  const { user, schoolId, fullName } = useAuth();
  const online = useOnline();
  const { day, keptAt, error, loading, reload, setDay } = useTeacherDay(user?.id, schoolId);
  const outbox = useOutbox(user?.id);
  const [clocking, setClocking] = useState(false);
  const [clockError, setClockError] = useState<string | null>(null);
  // When something kept on the phone has been sent, show the day as the server now has it.
  const kept = outbox.length;
  const keptBefore = useRef(kept);
  useEffect(() => {
    if (kept < keptBefore.current) reload();
    keptBefore.current = kept;
  }, [kept, reload]);

  if (loading) return <LoadingCards count={4} />;
  if (!day) {
    return (
      <div className="space-y-4">
        <PageTitle>Today</PageTitle>
        <ErrorNote>{error ?? 'Your day could not be loaded.'}</ErrorNote>
        <button onClick={reload} className="phone-press w-full min-h-12 rounded-2xl bg-primary text-white font-bold">Try again</button>
      </div>
    );
  }

  const at = nowHHMM();
  const isToday = day.date === toLocalYYYYMMDD();
  const waitingLessons = outbox.filter((i) => i.kind === 'lesson' && i.payload.lessonDate === day.date).map((i) => (i.kind === 'lesson' ? i.payload.timetableEntryId : ''));
  const states = lessonStates(day.schedule, day.completedLessonIds, waitingLessons, isToday ? at : '00:00');
  const sorted = [...day.schedule].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const current = sorted.find((e) => states.get(e.id) === 'now') ?? null;
  const next = sorted.find((e) => states.get(e.id) === 'next') ?? null;
  const hero = current ?? next;
  const firstNeed = sorted.find((e) => states.get(e.id) === 'need') ?? current;
  const classes = day.classResponsibilities.filter((c) => c.isCurrentUserClassTeacher);
  const waiting = outbox.filter((i) => i.state !== 'conflict' && i.state !== 'refused');
  const needsYou = outbox.filter((i) => i.state === 'conflict' || i.state === 'refused');

  const clockIn = async () => {
    if (!online) { setClockError('Clocking in needs a connection. Try again when you have signal.'); return; }
    setClocking(true); setClockError(null);
    try {
      const r = await teacherService.clockIn(day.teacherId);
      setDay((d) => ({ ...d, clockInStatus: { isClockedIn: r.isClockedIn, clockedInAt: r.clockedInAt, verificationMethod: r.verificationMethod, locationVerified: r.verificationMethod === 'verified_gps' } }));
    } catch (e) {
      setClockError(e instanceof Error ? e.message : 'Clock-in could not be saved. Please try again.');
    } finally { setClocking(false); }
  };

  return (
    <div className="space-y-5 phone-rise">
      <PageTitle eyebrow={new Date(`${day.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
        {greeting()}, {greetFirstName(fullName) || 'teacher'}
      </PageTitle>

      {keptAt && (
        <p className="rounded-2xl bg-warning-tint text-warning-text px-4 py-3 text-sm font-semibold">
          No signal · showing your day as loaded at {new Date(keptAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </p>
      )}

      {needsYou.length > 0 && (
        <Link to="/me#waiting" className="phone-press flex items-center gap-3 rounded-2xl bg-critical-tint text-critical-text px-4 py-3 font-bold">
          <Send className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">{needsYou.length === 1 ? `${itemTitle(needsYou[0])} needs your choice` : `${needsYou.length} saved items need your choice`}</span>
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </Link>
      )}
      {waiting.length > 0 && (
        <Link to="/me#waiting" className="phone-press flex items-center gap-3 rounded-2xl bg-warning-tint text-warning-text px-4 py-3 text-sm font-bold">
          <Send className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">{waiting.length} saved on this phone, waiting to send: {waiting.map(itemTitle).join(', ')}.</span>
        </Link>
      )}

      {day.clockInStatus.isClockedIn ? (
        <div className="flex items-center gap-3 rounded-2xl bg-success-tint text-success-text px-4 py-3">
          <span className="w-10 h-10 rounded-full bg-[var(--green)] text-white grid place-items-center shrink-0"><Check className="w-5 h-5" aria-hidden="true" /></span>
          <span><span className="block font-bold">Clocked in{day.clockInStatus.clockedInAt ? ` at ${timeLabel(day.clockInStatus.clockedInAt.slice(0, 5))}` : ''}</span><span className="block text-sm">Have a good day</span></span>
        </div>
      ) : isToday ? (
        <div className="space-y-2">
          <ClockInSlider onDone={() => void clockIn()} busy={clocking} />
          {clockError && <ErrorNote>{clockError}</ErrorNote>}
        </div>
      ) : null}

      {hero && (
        <Link to={lessonLink(hero)} className="phone-press block rounded-[24px] bg-gradient-to-br from-primary to-primary-hover text-white p-5 shadow-[0_14px_34px_rgba(15,107,107,.28)]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" /> {current ? 'Now' : 'Next'} · {timeLabel(hero.startTime)}–{timeLabel(hero.endTime)}
            </span>
            {hero.roomName && <span className="text-sm font-bold text-white/80">{hero.roomName}</span>}
          </div>
          <div className="text-[26px] font-extrabold tracking-tight mt-3">{hero.subjectName}</div>
          <div className="text-[15px] text-white/85">{[hero.className, hero.streamName].filter(Boolean).join(' ')}</div>
          {current && (() => {
            const total = Math.max(1, minutes(current.endTime) - minutes(current.startTime));
            const used = Math.max(0, Math.min(total, minutes(at) - minutes(current.startTime)));
            return (
              <>
                <div className="h-2 rounded bg-white/20 mt-4 overflow-hidden" aria-hidden="true"><div className="h-full rounded bg-[var(--sun)]" style={{ width: `${(100 * used) / total}%` }} /></div>
                <div className="text-sm text-white/80 mt-1.5">{used} of {total} minutes{next ? ` · next: ${next.subjectName}, ${next.className} at ${timeLabel(next.startTime)}` : ''}</div>
              </>
            );
          })()}
        </Link>
      )}

      <div className="grid grid-cols-4 gap-2.5">
        {[
          { to: classes[0] ? `/teacher/register?class=${classes[0].classId}${classes[0].streamId ? `&stream=${classes[0].streamId}` : ''}` : null, label: 'Register', icon: ClipboardList, colour: '#2E9D6A' },
          { to: firstNeed ? lessonLink(firstNeed) : null, label: 'Record lesson', icon: Mic, colour: '#F26B3A' },
          { to: '/teaching/assignments', label: 'Homework', icon: BookOpen, colour: '#0F6B6B' },
          { to: '/notifications', label: 'Alerts', icon: Bell, colour: '#8B5CC7' },
        ].map((q) => {
          const body = (
            <>
              <span className="w-12 h-12 rounded-2xl bg-white grid place-items-center shadow-[0_6px_18px_rgba(20,50,59,.08)]" style={{ color: q.colour }}>
                <q.icon className="w-6 h-6" aria-hidden="true" />
              </span>
              <span className="text-xs font-bold text-ink text-center leading-tight">{q.label}</span>
            </>
          );
          return q.to
            ? <Link key={q.label} to={q.to} className="phone-press flex flex-col items-center gap-1.5">{body}</Link>
            : <span key={q.label} className="flex flex-col items-center gap-1.5 opacity-40" aria-disabled="true">{body}</span>;
        })}
      </div>

      {classes.map((c) => {
        const kept = outbox.find((i) => i.kind === 'register' && i.payload.classId === c.classId && (i.payload.streamId ?? null) === (c.streamId ?? null) && i.payload.date === day.date);
        const taken = c.todayDailyAttendance?.isRecorded ? c.todayDailyAttendance : null;
        const counts = kept && kept.kind === 'register'
          ? { p: kept.payload.records.filter((r) => r.status === 'present').length, a: kept.payload.records.filter((r) => r.status === 'absent').length, l: kept.payload.records.filter((r) => r.status === 'late').length, n: kept.payload.records.length }
          : taken ? { p: taken.presentCount, a: taken.absentCount, l: taken.lateCount, n: taken.totalStudents } : null;
        const href = `/teacher/register?class=${c.classId}${c.streamId ? `&stream=${c.streamId}` : ''}`;
        return (
          <Link key={`${c.classId}:${c.streamId ?? ''}`} to={href} className="phone-press block">
            <Panel className="flex items-center gap-3.5">
              {counts ? (
                <Ring percent={counts.n ? (100 * (counts.p + counts.l)) / counts.n : 0} size={54} stroke={6} color="var(--green)" track="#E3EBEA">
                  <b className="text-xs">{counts.p + counts.l}</b>
                </Ring>
              ) : (
                <span className="w-[54px] h-[54px] rounded-full bg-[#FFF3CC] text-[#9A5B00] grid place-items-center shrink-0"><ClipboardList className="w-6 h-6" aria-hidden="true" /></span>
              )}
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">Morning register · {c.className}</span>
                <span className="block font-bold text-ink">{counts ? `${counts.p} present · ${counts.a} absent · ${counts.l} late` : 'Not taken yet'}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${kept ? 'bg-warning-tint text-warning-text' : taken ? 'bg-success-tint text-success-text' : 'bg-warning-tint text-warning-text'}`}>
                {kept ? 'On this phone' : taken ? 'Sent' : 'Take now'}
              </span>
            </Panel>
          </Link>
        );
      })}

      <Section title="Your lessons" action={<span className="text-sm text-text-muted">{sorted.length} today</span>}>
        {sorted.length === 0 ? (
          <Panel><p className="text-text-muted">No lessons on your timetable today.</p></Panel>
        ) : (
          <Panel className="py-1 divide-y divide-line/60">
            {sorted.map((e) => {
              const st = states.get(e.id) ?? 'later';
              const pill = PILL[st];
              const canOpen = st === 'need' || st === 'now';
              const row = (
                <>
                  <b className="w-16 shrink-0 text-sm tabular-nums">{timeLabel(e.startTime)}</b>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-ink truncate">{e.subjectName}</span>
                    <span className="block text-sm text-text-muted truncate">{[e.className, e.streamName].filter(Boolean).join(' ')}{e.roomName ? ` · ${e.roomName}` : ''}</span>
                  </span>
                  {pill && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${pill.cls}`}>{pill.text}</span>}
                </>
              );
              return canOpen
                ? <Link key={e.id} to={lessonLink(e)} className="phone-press flex items-center gap-3 py-3">{row}</Link>
                : <div key={e.id} className={`flex items-center gap-3 py-3 ${st === 'done' ? 'opacity-70' : ''}`}>{row}</div>;
            })}
          </Panel>
        )}
      </Section>

      <InstallCard />
    </div>
  );
};
