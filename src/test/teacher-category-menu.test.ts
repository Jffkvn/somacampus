/**
 * Teacher category chosen at hire decides the teacher's menu. It is a menu
 * choice only: route access is unchanged.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import { navigationFor } from '../config/navigation';
import { canAccessPath } from '../lib/teacherPrivacy';
import { staffService } from '../modules/staff/staffService';

const hrefs = (groups: ReturnType<typeof navigationFor>) =>
  groups.flatMap((g) => (g.subItems ? g.subItems.map((s) => s.href) : [g.href]));

beforeEach(() => {
  vi.clearAllMocks();
  // hireStaff refuses to run without a database address; set one so the test does not
  // depend on the shell's environment (CI sets it, a fresh checkout does not).
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
  mocks.rpc.mockResolvedValue({ data: 'emp-new', error: null });
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('teacher category menu', () => {
  it('a kindergarten teacher sees HR, notices, calendar, worksheets and Today only', () => {
    expect(hrefs(navigationFor('teacher', 'kindergarten')).sort()).toEqual([
      '/calendar', '/communication/announcements', '/communication/messages',
      '/people/hr/advances', '/people/hr/leave', '/people/hr/payslips',
      '/teacher/today', '/teaching/worksheets',
    ]);
  });

  it('the short menu also shows while the category is loading, so teaching menus never flash', () => {
    expect(hrefs(navigationFor('teacher', 'loading'))).toEqual(hrefs(navigationFor('teacher', 'kindergarten')));
  });

  it('a primary teacher keeps teaching, term planning and marks; no online or leadership entries', () => {
    const links = hrefs(navigationFor('teacher', 'primary'));
    for (const href of ['/teacher/week', '/teaching/assignments', '/planning/schemes', '/curriculum', '/reports/learner', '/activities']) {
      expect(links).toContain(href);
    }
    for (const href of ['/teaching/online', '/online/centre', '/planning/timetable/builder', '/assessments/grading']) {
      expect(links).not.toContain(href);
    }
  });

  it('the category does not narrow other roles and is not an access rule', () => {
    expect(hrefs(navigationFor('principal', 'kindergarten'))).toEqual(hrefs(navigationFor('principal')));
    expect(hrefs(navigationFor('principal'))).not.toContain('/online/centre');
    expect(canAccessPath('teacher', '/teaching/assignments')).toBe(true);
  });

  it('hiring sends the chosen category for a teacher and none for other staff', async () => {
    const base = { schoolId: 'school-1', firstName: 'Ada', lastName: 'Okello', role: 'Teacher', department: 'Academics', contractType: 'permanent' as const };
    await staffService.hireStaff({ ...base, isTeacher: true, teachingLevel: 'kindergarten' }, 'principal');
    expect(mocks.rpc).toHaveBeenLastCalledWith('hire_staff_member', expect.objectContaining({ p_teaching_level: 'kindergarten' }));
    await staffService.hireStaff({ ...base, isTeacher: false, teachingLevel: 'kindergarten' }, 'principal');
    expect(mocks.rpc).toHaveBeenLastCalledWith('hire_staff_member', expect.objectContaining({ p_teaching_level: null }));
  });
});
