import { learningCockpitService } from '../learning/learningCockpitService';
import { AUTH_CLEARED_EVENT, ROLE_KNOWN_EVENT } from '../../lib/authEvents';
import { resolveMyStaffIdentity } from '../auth/staffIdentity';
import { clearTeacherTodayCache, teacherService } from './teacherService';
import { toLocalYYYYMMDD } from './scheduleUtils';

const homework = new Map<string, { at: number; promise: ReturnType<typeof learningCockpitService.getTeacherCockpit> }>();
const keyFor = (schoolId: string, teacherId: string, date: string) => `${schoolId}:${teacherId}:${date}`;
/** A role-event preload is consumed once; subsequent page visits read fresh work. */
export function loadTeacherHomework(teacherId: string, schoolId: string, date: string) {
  const key = keyFor(schoolId, teacherId, date);
  const hit = homework.get(key);
  homework.delete(key);
  return hit && Date.now() - hit.at < 15_000 ? hit.promise
    : learningCockpitService.getTeacherCockpit(teacherId, schoolId, new Date(`${date}T12:00:00`));
}

let generation = 0;
if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_CLEARED_EVENT, () => { ++generation; homework.clear(); clearTeacherTodayCache(); });
  window.addEventListener(ROLE_KNOWN_EVENT, (event) => {
    const detail = (event as CustomEvent<{ userId: string; role: string; schoolId: string | null }>).detail;
    if (detail?.role !== 'teacher' || !detail.schoolId || !detail.userId) return;
    const version = generation;
    void resolveMyStaffIdentity(detail.schoolId, detail.userId).then((staff) => {
      if (!staff || version !== generation) return;
      const date = toLocalYYYYMMDD();
      const key = keyFor(detail.schoolId!, staff.id, date);
      const promise = learningCockpitService.getTeacherCockpit(staff.id, detail.schoolId!, new Date(`${date}T12:00:00`));
      homework.set(key, { at: Date.now(), promise });
      void promise.catch(() => { if (homework.get(key)?.promise === promise) homework.delete(key); });
      return teacherService.getTeacherToday(staff.id, date, detail.schoolId!, staff);
    }).catch(() => {
      // A preload is optional: the page retries and displays the real error.
      // A failed read never becomes a cached empty teaching day.
    });
  });
}
