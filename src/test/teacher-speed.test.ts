import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: m.from } }));
import { quizService } from '../modules/learning/quizService';
import { clearTeacherTodayCache, teacherService } from '../modules/teacher/teacherService';

const EMPLOYEE = '10000000-0000-0000-0000-000000000001';
const SCHOOL = '20000000-0000-0000-0000-000000000001';
type Reply = { data: any; error: { message: string } | null };
const deferred = () => {
  let resolve!: (r: Reply) => void;
  const promise = new Promise<Reply>((r) => { resolve = r; });
  return { promise, resolve };
};
let started: string[];
let filters: Array<[string, string, any[]]>;
let replies: Record<string, Reply | Promise<Reply>>;
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

beforeEach(() => {
  clearTeacherTodayCache();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test-speed.supabase.co');
  started = []; filters = []; replies = {};
  m.from.mockImplementation((table: string) => {
    const run = () => { started.push(table); return Promise.resolve(replies[table] ?? { data: [], error: null }); };
    const q: any = { then: (ok: any, no: any) => run().then(ok, no), maybeSingle: run };
    for (const method of ['select', 'eq', 'in', 'is', 'lte', 'gte', 'or', 'order', 'limit']) {
      q[method] = (...args: any[]) => { filters.push([table, method, args]); return q; };
    }
    return q;
  });
});
afterEach(() => vi.unstubAllEnvs());

describe('quiz reads start together and fail closed', () => {
  it('loads header and safe questions together, without answer keys', async () => {
    const header = deferred(); replies.learning_quizzes = header.promise;
    replies.learning_quiz_items = { data: [{ marks: 1, sort_order: 0, question: { id: 'q', question_type: 'true_false', prompt: 'Test?', options: [] } }], error: null };
    const load = quizService.getQuizWithQuestions('quiz');
    await flush();
    const early = [...started];
    header.resolve({ data: { id: 'quiz', title: 'Numbers' }, error: null });
    const pack = await load;
    expect(early).toContain('learning_quiz_items');
    expect(filters.find(([table, method]) => table === 'learning_quiz_items' && method === 'select')?.[2][0]).not.toContain('answer_key');
    expect(pack?.items[0].question.answerKey).toEqual({});
  });

  it('loads quiz rows alongside allocations and real online assignment/session reads', async () => {
    const allocations = deferred(); replies.teaching_allocations = allocations.promise;
    const load = quizService.listTeacherQuizzes(SCHOOL, EMPLOYEE);
    await flush();
    const early = [...started];
    allocations.resolve({ data: [], error: null });
    await load;
    expect(early).toContain('learning_quizzes');
    expect(early).toContain('online_teaching_assignments');
    expect(early).toContain('online_sessions');
    expect(filters.some(([, , args]) => args.includes('instructor_employee_id'))).toBe(false);
  });

  it('rejects failed context reads instead of showing an unfiltered quiz list', async () => {
    replies.teaching_allocations = { data: null, error: { message: 'Denied' } };
    await expect(quizService.listTeacherQuizzes(SCHOOL, EMPLOYEE)).rejects.toThrow('Denied');
  });

  it('keeps allocation class/subject pairs and assigned online offerings separate', async () => {
    replies.teaching_allocations = { data: [{ class_id: 'A', subject_id: 'math' }, { class_id: 'B', subject_id: 'science' }], error: null };
    replies.online_teaching_assignments = { data: [{ offering_id: 'mine' }], error: null };
    replies.learning_quizzes = { data: [
      { id: 'correct', class_id: 'A', subject_id: 'math' },
      { id: 'cross-product', class_id: 'A', subject_id: 'science' },
      { id: 'online', online_offering_id: 'mine' },
      { id: 'someone-else', online_offering_id: 'theirs' },
    ], error: null };
    expect((await quizService.listTeacherQuizzes(SCHOOL, EMPLOYEE)).map((q) => q.id)).toEqual(['correct', 'online']);
  });
});

describe('Today reads', () => {
  it('reads register status while pupil counts are still loading', async () => {
    replies.class_teachers = { data: [{ class_id: 'class', teacher_id: EMPLOYEE, effective_from: '2026-01-01', classes: { name: 'Year 4' } }], error: null };
    replies.teacher_attendance = { data: null, error: null };
    replies.student_attendance_sessions = { data: [], error: null };
    const enrolments = deferred(); replies.student_enrolments = enrolments.promise;
    const load = teacherService.getTeacherToday(EMPLOYEE, '2026-10-21', SCHOOL);
    await flush();
    const early = [...started];
    enrolments.resolve({ data: [{ student_id: 'child', class_id: 'class', start_date: '2026-01-01' }], error: null });
    const data = await load;
    expect(early).toContain('student_attendance_sessions');
    expect(data.classResponsibilities[0].studentCount).toBe(1);
    expect(filters).toContainEqual(['student_attendance_sessions', 'eq', ['school_id', SCHOOL]]);
    expect(filters).toContainEqual(['student_attendance_sessions', 'eq', ['date', '2026-10-21']]);
  });

  it('shares an in-flight Today read, without sharing another school or date', async () => {
    replies.teacher_attendance = { data: null, error: null };
    const lessons = deferred(); replies.lessons = lessons.promise;
    const one = teacherService.getTeacherToday(EMPLOYEE, '2026-10-22', SCHOOL);
    const same = teacherService.getTeacherToday(EMPLOYEE, '2026-10-22', SCHOOL);
    const otherSchool = teacherService.getTeacherToday(EMPLOYEE, '2026-10-22', 'other-school');
    const otherDate = teacherService.getTeacherToday(EMPLOYEE, '2026-10-23', SCHOOL);
    await flush();
    const count = started.filter((t) => t === 'lessons').length;
    lessons.resolve({ data: [], error: null });
    await Promise.all([one, same, otherSchool, otherDate]);
    expect(count).toBe(3);
  });

  it('clears a pending Today load on logout instead of repopulating its cache later', async () => {
    replies.teacher_attendance = { data: null, error: null };
    const lessons = deferred(); replies.lessons = lessons.promise;
    const old = teacherService.getTeacherToday(EMPLOYEE, '2026-10-24', SCHOOL);
    await flush();
    clearTeacherTodayCache();
    lessons.resolve({ data: [], error: null });
    await old;
    replies.lessons = { data: [], error: null };
    await teacherService.getTeacherToday(EMPLOYEE, '2026-10-24', SCHOOL);
    expect(started.filter((t) => t === 'lessons')).toHaveLength(2);
  });

  it('keeps stream-specific and whole-class registers separate in a batched response', async () => {
    replies.class_teachers = { data: [
      { class_id: 'class', stream_id: 'blue', teacher_id: EMPLOYEE, classes: { name: 'Year 4' } },
      { class_id: 'class', stream_id: null, teacher_id: EMPLOYEE, classes: { name: 'Year 4' } },
    ], error: null };
    replies.student_attendance_sessions = { data: [
      { id: 'blue-register', class_id: 'class', stream_id: 'blue', total_students: 40 },
      { id: 'whole-register', class_id: 'class', stream_id: null, total_students: 160 },
      { id: 'unrelated', class_id: 'another-class', stream_id: null },
      { id: 'unrelated-duplicate', class_id: 'another-class', stream_id: null },
    ], error: null };
    replies.teacher_attendance = { data: null, error: null };
    const day = await teacherService.getTeacherToday(EMPLOYEE, '2026-10-25', SCHOOL);
    expect(day.classResponsibilities.map((c) => c.todayDailyAttendance?.sessionId)).toEqual(['blue-register', 'whole-register']);
    expect(started.filter((t) => t === 'student_attendance_sessions')).toHaveLength(1);
  });
});
