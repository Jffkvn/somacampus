import { beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), linked: vi.fn(), finance: vi.fn(), memberships: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('../modules/auth/parentIdentity', () => ({ resolveMyChildIds: mocks.linked }));
vi.mock('../modules/finance/financeService', () => ({ financeService: { getStudentFeeStatement: mocks.finance } }));
vi.mock('../modules/activities/activityService', () => ({ activityService: { getMemberships: mocks.memberships } }));
import { parentService } from '../modules/parent/parentService';
let calls: Array<{ table: string; column: string; value: unknown }>;
let attendance: Promise<{ data: unknown[]; error: unknown }>;
let finishAttendance: (value: { data: unknown[]; error: unknown }) => void;
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
  calls = []; attendance = new Promise((resolve) => { finishAttendance = resolve; });
  mocks.linked.mockResolvedValue(['child-a']); mocks.rpc.mockResolvedValue({ data: [], error: null }); mocks.finance.mockResolvedValue(null); mocks.memberships.mockResolvedValue([]);
  mocks.from.mockImplementation((table: string) => {
    const result = () => table === 'students' ? Promise.resolve({ data: { id: 'child-a', admission_number: 'A', person: { first_name: 'Amina' } }, error: null })
      : table === 'student_enrolments' ? Promise.resolve({ data: { class_id: 'class-a', classes: { id: 'class-a', name: 'Year 2' } }, error: null })
      : table === 'student_attendance_records' ? attendance : Promise.resolve({ data: [], error: null });
    const b: any = {};
    for (const method of ['select', 'order', 'limit']) b[method] = () => b;
    b.eq = (column: string, value: unknown) => { calls.push({ table, column, value }); return b; };
    b.maybeSingle = result; b.then = (resolve: any, reject: any) => result().then(resolve, reject);
    return b;
  });
});
describe('parent overview independent reads', () => {
  it('starts academics, finance and memberships while attendance is still pending', async () => {
    const overview = parentService.getChildOverview('school-a', 'child-a');
    try {
      await waitFor(() => expect(mocks.memberships).toHaveBeenCalledWith('school-a', { studentId: 'child-a' }));
      expect(mocks.finance).toHaveBeenCalledWith('child-a');
      expect(mocks.from).toHaveBeenCalledWith('student_submissions');
      expect(mocks.rpc).toHaveBeenCalledWith('get_child_teacher_notes', { p_school_id: 'school-a', p_student_id: 'child-a' });
      // Class lesson notes are for leadership and teachers, not parents.
      expect(mocks.from).not.toHaveBeenCalledWith('lessons');
      for (const table of ['student_attendance_records', 'student_submissions']) expect(calls).toContainEqual({ table, column: 'school_id', value: 'school-a' });
    } finally { finishAttendance({ data: [], error: null }); }
    expect((await overview)?.child.studentId).toBe('child-a');
  });
  it('keeps the server family-membership gate before any overview or fee reads', async () => {
    expect(await parentService.getChildOverview('school-a', 'unlinked')).toBeNull();
    expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.finance).not.toHaveBeenCalled(); expect(mocks.memberships).not.toHaveBeenCalled();
  });
  it('still rejects an independent query error rather than creating an empty success', async () => {
    const overview = parentService.getChildOverview('school-a', 'child-a');
    finishAttendance({ data: [], error: { message: 'attendance unavailable' } });
    await expect(overview).rejects.toThrow('Failed to load child overview.');
  });
});
