/**
 * The teacher's day for the phone screens, through the same services as the computer page.
 * The last day loaded and each class list are kept on the phone, so with no signal the teacher
 * still sees their day (labelled with when it was loaded) and can take the register.
 */
import { useCallback, useEffect, useState } from 'react';
import { resolveMyStaffIdentity } from '@/modules/auth/staffIdentity';
import { teacherService } from '@/modules/teacher/teacherService';
import { toLocalYYYYMMDD } from '@/modules/teacher/scheduleUtils';
import type { ClassResponsibility, TeacherTodayViewModel } from '@/types/domain';
import type { Mark } from './outbox';

const DAY_KEY = 'somacampus.teacherDay.v1';
const ROSTER_KEY = 'somacampus.rosters.v1';

interface KeptDay { userId: string; at: string; day: TeacherTodayViewModel }
export interface Pupil { id: string; name: string; admissionNumber: string; status: Mark }
interface KeptRoster { userId: string; at: string; pupils: Pupil[] }

const store = {
  get<T>(key: string): T | null {
    try { const raw = window.localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
  },
  set(key: string, value: unknown): void {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  },
};

export const rosterKey = (c: { classId: string; streamId?: string }, date: string) => `${c.classId}:${c.streamId ?? ''}:${date}`;

/** Remove what this phone kept for a person (sign-out on a shared phone). */
export function forgetStaffDay(): void {
  try { window.localStorage.removeItem(DAY_KEY); window.localStorage.removeItem(ROSTER_KEY); } catch { /* ignore */ }
}

export function keptRoster(userId: string, c: { classId: string; streamId?: string }, date: string): KeptRoster | null {
  const all = store.get<Record<string, KeptRoster>>(ROSTER_KEY) ?? {};
  const hit = all[rosterKey(c, date)];
  return hit && hit.userId === userId ? hit : null;
}

function keepRoster(userId: string, c: { classId: string; streamId?: string }, date: string, pupils: Pupil[]): void {
  const all = store.get<Record<string, KeptRoster>>(ROSTER_KEY) ?? {};
  // Keep only today's lists, for this person.
  const fresh = Object.fromEntries(Object.entries(all).filter(([k, v]) => k.endsWith(`:${date}`) && v.userId === userId));
  fresh[rosterKey(c, date)] = { userId, at: new Date().toISOString(), pupils };
  store.set(ROSTER_KEY, fresh);
}

/** Load a class list, keeping it on the phone; with no signal, use the one kept earlier today. */
export async function loadRoster(userId: string, schoolId: string, c: ClassResponsibility, date: string): Promise<{ pupils: Pupil[]; keptAt: string | null }> {
  try {
    const pupils = await teacherService.getClassStudents(c.classId, c.streamId, date, schoolId);
    keepRoster(userId, c, date, pupils);
    return { pupils, keptAt: null };
  } catch (err) {
    const kept = keptRoster(userId, c, date);
    if (kept) return { pupils: kept.pupils, keptAt: kept.at };
    throw err;
  }
}

export interface TeacherDay {
  day: TeacherTodayViewModel | null;
  /** Set when showing the copy kept on the phone (no signal). */
  keptAt: string | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
  setDay: (update: (d: TeacherTodayViewModel) => TeacherTodayViewModel) => void;
}

export function useTeacherDay(userId: string | undefined, schoolId: string | null): TeacherDay {
  const [state, setState] = useState<{ day: TeacherTodayViewModel | null; keptAt: string | null; error: string | null; loading: boolean }>({ day: null, keptAt: null, error: null, loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!userId || !schoolId) {
      setState({ day: null, keptAt: null, error: 'No school selected. Sign in again.', loading: false });
      return;
    }
    let active = true;
    const date = toLocalYYYYMMDD();
    (async () => {
      try {
        const staff = await resolveMyStaffIdentity(schoolId, userId);
        if (!staff) throw new Error('No staff record is linked to this account. Ask the school office to check it.');
        const day = await teacherService.getTeacherToday(staff.id, date, schoolId, staff);
        if (!active) return;
        store.set(DAY_KEY, { userId, at: new Date().toISOString(), day } satisfies KeptDay);
        setState({ day, keptAt: null, error: null, loading: false });
        // Keep each class list for a register taken with no signal later.
        for (const c of day.classResponsibilities.filter((r) => r.isCurrentUserClassTeacher)) {
          void loadRoster(userId, schoolId, c, date).catch(() => undefined);
        }
      } catch (err) {
        if (!active) return;
        const kept = store.get<KeptDay>(DAY_KEY);
        if (kept && kept.userId === userId && kept.day.date === date) setState({ day: kept.day, keptAt: kept.at, error: null, loading: false });
        else setState({ day: null, keptAt: null, error: err instanceof Error ? err.message : 'Your day could not be loaded.', loading: false });
      }
    })();
    return () => { active = false; };
  }, [userId, schoolId, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setDay = useCallback((update: (d: TeacherTodayViewModel) => TeacherTodayViewModel) => {
    setState((s) => (s.day ? { ...s, day: update(s.day) } : s));
  }, []);
  return { ...state, reload, setDay };
}
