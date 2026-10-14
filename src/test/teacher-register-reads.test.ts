import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from, rpc: vi.fn() } }));
import { teacherService } from '../modules/teacher/teacherService';

let results: Record<string, { data: unknown; error: null | { message: string } }>;
const calls: Array<[string, string, unknown]> = [];
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  calls.length = 0;
  results = { student_enrolments: { data: [{ student_id: 'pupil', start_date: '2026-09-01', end_date: null, students: { id: 'pupil', admission_number: '001', person: { first_name: 'Real', last_name: 'Pupil' } } }], error: null }, student_attendance_sessions: { data: [{ id: 'session' }], error: null }, student_attendance_records: { data: [{ student_id: 'pupil', status: 'absent' }], error: null } };
  from.mockImplementation((table: string) => {
    const q: any = { then: (ok: any, fail: any) => Promise.resolve(results[table] ?? { data: [], error: null }).then(ok, fail) };
    for (const op of ['select', 'eq', 'lte', 'gte', 'or', 'is', 'limit', 'in', 'order']) q[op] = (...args: unknown[]) => { calls.push([table, op, args]); return q; };
    return q;
  });
});
afterEach(() => vi.unstubAllEnvs());

describe('Daily register reads fail closed', () => {
  it('throws when the recorded attendance session cannot be read', async () => {
    results.student_attendance_sessions = { data: null, error: { message: 'Session denied' } };
    await expect(teacherService.getClassStudents('class', undefined, '2026-10-13')).rejects.toThrow('Session denied');
  });
  it('throws when recorded marks cannot be read instead of marking all present', async () => {
    results.student_attendance_records = { data: null, error: { message: 'Marks denied' } };
    await expect(teacherService.getClassStudents('class', undefined, '2026-10-13')).rejects.toThrow('Marks denied');
  });
  it('uses the selected date enrolment window, including a withdrawn pupil before withdrawal', async () => {
    results.student_enrolments.data = [
      { student_id: 'pupil', start_date: '2026-09-01', end_date: '2026-10-15', status: 'withdrawn', students: { id: 'pupil', admission_number: '001', person: { first_name: 'Real', last_name: 'Pupil' } } },
      { student_id: 'future', start_date: '2026-10-20', end_date: null, students: { id: 'future', admission_number: '002', person: { first_name: 'Future', last_name: 'Pupil' } } },
    ];
    const pupils = await teacherService.getClassStudents('class', undefined, '2026-10-13');
    expect(pupils.map(p => p.id)).toEqual(['pupil']);
    expect(pupils[0].status).toBe('absent');
  });
  it('uses the explicit null stream when reading an unstreamed register', async () => {
    await teacherService.getClassStudents('class', undefined, '2026-10-13');
    expect(calls).toContainEqual(['student_attendance_sessions', 'is', ['stream_id', null]]);
  });
  it('one pupil with overlapping enrolment rows appears only once in a whole-class register', async () => {
    const enrolment = (results.student_enrolments.data as any[])[0];
    results.student_enrolments.data = [enrolment, { ...enrolment }];
    const pupils = await teacherService.getClassStudents('class', undefined, '2026-10-13');
    expect(pupils.map(p => p.id)).toEqual(['pupil']);
  });

});
