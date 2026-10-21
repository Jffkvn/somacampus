import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ from: vi.fn(), getSession: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: m.from, auth: { getSession: m.getSession } } }));
import { clearStaffIdentity, loadMyStaffRecords, resolveMyStaffIdentity } from '../modules/auth/staffIdentity';

let rows: any[];
let fail: boolean;
let filters: any[];
beforeEach(() => {
  clearStaffIdentity(); fail = false; filters = [];
  rows = [{ id: 'employee-a', school_id: 'school-a', teaching_level: 'kindergarten', person: { id: 'person', auth_user_id: 'user-a', first_name: 'Teacher', last_name: 'A' } }];
  m.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-a' } } }, error: null });
  m.from.mockClear();
  m.from.mockImplementation(() => {
    const q: any = { select: () => q, eq: (...args: any[]) => { filters.push(args); return q; },
      then: (ok: any, no: any) => Promise.resolve({ data: fail ? null : rows, error: fail ? { message: 'Denied' } : null }).then(ok, no) };
    return q;
  });
});
afterEach(() => clearStaffIdentity());

it('reuses one own-person joined read for Today, menus and the next screen', async () => {
  const early = loadMyStaffRecords('user-a');
  const [staff, again] = await Promise.all([resolveMyStaffIdentity('school-a', 'user-a'), resolveMyStaffIdentity('school-a', 'user-a'), early]);
  expect(staff?.id).toBe('employee-a');
  expect(again?.teachingLevel).toBe('kindergarten');
  expect(m.from).toHaveBeenCalledTimes(1);
  expect(filters).toContainEqual(['person.auth_user_id', 'user-a']);
});

it('never substitutes another school employment', async () => {
  rows.push({ ...rows[0], id: 'employee-b', school_id: 'school-b' });
  expect((await resolveMyStaffIdentity('school-b', 'user-a'))?.id).toBe('employee-b');
  expect(await resolveMyStaffIdentity('school-c', 'user-a')).toBeNull();
});

it('throws on a failed read, discards the failure, and retries the real database', async () => {
  fail = true;
  await expect(resolveMyStaffIdentity('school-a', 'user-a')).rejects.toThrow('Denied');
  fail = false;
  expect((await resolveMyStaffIdentity('school-a', 'user-a'))?.id).toBe('employee-a');
  expect(m.from).toHaveBeenCalledTimes(2);
});

it('clears pending work on logout so a late response cannot become the next session cache', async () => {
  const old = loadMyStaffRecords('user-a');
  clearStaffIdentity();
  await old;
  rows = [{ ...rows[0], id: 'fresh' }];
  expect((await resolveMyStaffIdentity('school-a', 'user-a'))?.id).toBe('fresh');
  expect(m.from).toHaveBeenCalledTimes(2);
});

it('rejects ambiguous staff identities and requires a school', async () => {
  rows.push({ ...rows[0], id: 'duplicate' });
  await expect(resolveMyStaffIdentity('school-a', 'user-a')).rejects.toThrow(/unique|more than one/i);
  await expect(resolveMyStaffIdentity('', 'user-a')).rejects.toThrow(/school/i);
});
