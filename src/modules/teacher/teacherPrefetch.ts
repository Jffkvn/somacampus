import { AUTH_CLEARED_EVENT, ROLE_KNOWN_EVENT } from '../../lib/authEvents';
import { resolveMyStaffIdentity } from '../auth/staffIdentity';
import { clearTeacherTodayCache, teacherService } from './teacherService';
import { toLocalYYYYMMDD } from './scheduleUtils';

let generation = 0;
if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_CLEARED_EVENT, () => { ++generation; clearTeacherTodayCache(); });
  window.addEventListener(ROLE_KNOWN_EVENT, (event) => {
    const detail = (event as CustomEvent<{ userId: string; role: string; schoolId: string | null }>).detail;
    if (detail?.role !== 'teacher' || !detail.schoolId || !detail.userId) return;
    const version = generation;
    void resolveMyStaffIdentity(detail.schoolId, detail.userId).then((staff) => {
      if (!staff || version !== generation) return;
      return teacherService.getTeacherToday(staff.id, toLocalYYYYMMDD(), detail.schoolId!, staff);
    }).catch(() => {
      // A preload is optional: the page retries and displays the real error.
      // A failed read never becomes a cached empty teaching day.
    });
  });
}
