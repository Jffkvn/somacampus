import { beforeEach, expect, it, vi } from 'vitest';
import { AUTH_CLEARED_EVENT, ROLE_KNOWN_EVENT } from '../lib/authEvents';
const m = vi.hoisted(() => ({ resolve: vi.fn(), today: vi.fn(), clear: vi.fn(), cockpit: vi.fn() }));
vi.mock('../modules/auth/staffIdentity', () => ({ resolveMyStaffIdentity: m.resolve }));
vi.mock('../modules/teacher/teacherService', () => ({ teacherService: { getTeacherToday: m.today }, clearTeacherTodayCache: m.clear }));
vi.mock('../modules/learning/learningCockpitService', () => ({ learningCockpitService: { getTeacherCockpit: m.cockpit } }));
import '../modules/teacher/teacherPrefetch';

const known = (role: string, schoolId: string | null = 'school') =>
  window.dispatchEvent(new CustomEvent(ROLE_KNOWN_EVENT, { detail: { userId: 'auth-user', role, schoolId } }));
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
beforeEach(() => {
  vi.clearAllMocks();
  window.dispatchEvent(new Event(AUTH_CLEARED_EVENT));
  m.resolve.mockResolvedValue({ id: 'staff', schoolId: 'school', firstName: 'Teacher', lastName: '', teachingLevel: 'primary' });
  m.today.mockResolvedValue({}); m.cockpit.mockResolvedValue({});
});

it('preloads the server-confirmed teacher school and passes the resolved staff record onward', async () => {
  known('teacher'); await flush();
  expect(m.resolve).toHaveBeenCalledWith('school', 'auth-user');
  expect(m.today).toHaveBeenCalledWith('staff', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 'school', expect.objectContaining({ id: 'staff', schoolId: 'school' }));
});

it('does not preload other roles or a missing school', async () => {
  for (const role of ['principal', 'admin', 'student', 'parent', 'bursar']) known(role);
  known('teacher', null); await flush();
  expect(m.resolve).not.toHaveBeenCalled();
  expect(m.today).not.toHaveBeenCalled();
});

it('does not start stale work when staff identity finishes after logout', async () => {
  let finish!: (staff: any) => void;
  m.resolve.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  known('teacher');
  window.dispatchEvent(new Event(AUTH_CLEARED_EVENT));
  finish({ id: 'old-staff' }); await flush();
  expect(m.today).not.toHaveBeenCalled();
  expect(m.clear).toHaveBeenCalled();
});
