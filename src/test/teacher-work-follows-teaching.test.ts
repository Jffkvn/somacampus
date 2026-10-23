import { describe, expect, it, vi, beforeEach } from 'vitest';
import { timetableSolverService } from '../modules/planning/timetableSolverService';

const { mockFrom, mockRpc } = vi.hoisted(() => ({ mockFrom: vi.fn(), mockRpc: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: mockFrom, rpc: mockRpc } }));

describe('the timetable is built stream by stream', () => {
  it('two streams of one year can have lessons at the same time', () => {
    const slots = [{ dayOfWeek: 1, periodNumber: 1, startTime: '08:00', endTime: '08:40', isBreak: false }] as any;
    const result = timetableSolverService.solveTimetable({
      slots,
      requirements: [
        { classId: 'y5', streamId: 'blue', className: 'Year 5 Blue', subjectId: 'math', subjectName: 'Mathematics', teacherId: 'sarah', teacherName: 'Sarah', periodsPerWeek: 1, isAllocated: true },
        { classId: 'y5', streamId: 'green', className: 'Year 5 Green', subjectId: 'sci', subjectName: 'Science', teacherId: 'david', teacherName: 'David', periodsPerWeek: 1, isAllocated: true },
      ] as any,
    });
    expect(result.assignments).toHaveLength(2);
    expect(new Set(result.assignments.map((a: any) => a.streamId))).toEqual(new Set(['blue', 'green']));
  });

  it('a school can mix years without streams and years with several', () => {
    const slots = [
      { dayOfWeek: 1, periodNumber: 1, startTime: '08:00', endTime: '08:40', isBreak: false },
      { dayOfWeek: 1, periodNumber: 2, startTime: '08:40', endTime: '09:20', isBreak: false },
    ] as any;
    const result = timetableSolverService.solveTimetable({
      slots,
      requirements: [
        { classId: 'y1', className: 'Year 1', subjectId: 'math', subjectName: 'Mathematics', teacherId: 'mary', teacherName: 'Mary', periodsPerWeek: 1, isAllocated: true },
        { classId: 'y1', className: 'Year 1', subjectId: 'eng', subjectName: 'English', teacherId: 'paul', teacherName: 'Paul', periodsPerWeek: 1, isAllocated: true },
        { classId: 'y5', streamId: 'blue', className: 'Year 5 Blue', subjectId: 'math', subjectName: 'Mathematics', teacherId: 'sarah', teacherName: 'Sarah', periodsPerWeek: 1, isAllocated: true },
        { classId: 'y5', streamId: 'green', className: 'Year 5 Green', subjectId: 'sci', subjectName: 'Science', teacherId: 'david', teacherName: 'David', periodsPerWeek: 1, isAllocated: true },
      ] as any,
    });
    expect(result.assignments).toHaveLength(4);
    // Year 1 has no streams, so it is one group: its two lessons are in different periods.
    const y1 = result.assignments.filter((a: any) => a.classId === 'y1').map((a: any) => a.slot.periodNumber);
    expect(new Set(y1).size).toBe(2);
  });

  it('one stream still cannot have two lessons at once', () => {
    const slots = [{ dayOfWeek: 1, periodNumber: 1, startTime: '08:00', endTime: '08:40', isBreak: false }] as any;
    const result = timetableSolverService.solveTimetable({
      slots,
      requirements: [
        { classId: 'y5', streamId: 'blue', className: 'Year 5 Blue', subjectId: 'math', subjectName: 'Mathematics', teacherId: 'sarah', teacherName: 'Sarah', periodsPerWeek: 1, isAllocated: true },
        { classId: 'y5', streamId: 'blue', className: 'Year 5 Blue', subjectId: 'sci', subjectName: 'Science', teacherId: 'david', teacherName: 'David', periodsPerWeek: 1, isAllocated: true },
      ] as any,
    });
    expect(result.assignments).toHaveLength(1);
  });
});

describe('exam marks: a teacher marks only the pupils they teach', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pupils of another stream come back read-only', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NODE_ENV', 'development'); // the exam service treats tests as offline otherwise
    const { examService } = await import('../modules/learning/examService');
    const chain = (data: unknown) => {
      const b: any = {};
      for (const m of ['select', 'eq', 'in', 'order', 'is']) b[m] = () => b;
      b.then = (resolve: any) => Promise.resolve({ data, error: null }).then(resolve);
      return b;
    };
    mockFrom.mockImplementation((table: string) => {
      if (table === 'student_enrolments') return chain([{ student_id: 'amari' }, { student_id: 'calvin' }]);
      if (table === 'exam_marks') return chain([]);
      if (table === 'students') return chain([]);
      return chain([]);
    });
    mockRpc.mockResolvedValue({ data: ['amari'], error: null });
    const rows = await examService.listCandidates({ id: 'sit-1', schoolId: 'school-1', classId: 'y5' } as any);
    expect(mockRpc).toHaveBeenCalledWith('my_markable_pupils', { p_sitting_id: 'sit-1' });
    expect(rows.find((r) => r.studentId === 'amari')?.canMark).toBe(true);
    expect(rows.find((r) => r.studentId === 'calvin')?.canMark).toBe(false);
    vi.unstubAllEnvs();
  });
});
