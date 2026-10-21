import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: m.from } }));
import { clearTeacherTodayCache, teacherService } from '../modules/teacher/teacherService';
import { quizService } from '../modules/learning/quizService';
import { learningCockpitService } from '../modules/learning/learningCockpitService';

const teacher = '10000000-0000-0000-0000-000000000001';
const school = '20000000-0000-0000-0000-000000000001';
let rows: Record<string, any>;
let started: string[];
let calls: Array<[string, string, any[]]>;
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
beforeEach(() => {
  clearTeacherTodayCache(); m.from.mockClear();
  vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  rows = { teacher_attendance: null }; started = []; calls = [];
  m.from.mockImplementation((table: string) => {
    const run = () => { started.push(table); return Promise.resolve(rows[table] ?? (table === 'teacher_attendance' ? null : [])).then(data => ({ data, error: null })); };
    const q: any = { then: (ok: any, no: any) => run().then(ok, no), maybeSingle: run };
    for (const method of ['select', 'eq', 'in', 'is', 'lte', 'gte', 'lt', 'or', 'order', 'limit']) q[method] = (...args: any[]) => { calls.push([table, method, args]); return q; };
    return q;
  });
});
afterEach(() => vi.unstubAllEnvs());

it('starts the school/date register read before class assignments finish loading', async () => {
  let done!: (rows: any[]) => void;
  rows.class_teachers = new Promise(resolve => { done = resolve; });
  const loading = teacherService.getTeacherToday(teacher, '2026-10-21', school);
  await flush(); const early = [...started]; done([]); await loading;
  expect(early).toContain('student_attendance_sessions');
  expect(calls).toContainEqual(['student_attendance_sessions', 'eq', ['school_id', school]]);
  expect(calls).toContainEqual(['student_attendance_sessions', 'eq', ['date', '2026-10-21']]);
});

it('loads Today and previous-week reminders from one timetable and one lesson read', async () => {
  const period = (id: string, weekday: number) => ({ id, day_of_week: weekday, class_id: 'class', teacher_id: teacher, start_time: '08:00', end_time: '09:00', created_at: '2026-09-01',
    subjects: { name: 'Science' }, classes: { name: 'Year 4' }, timetables: { is_active: true, status: 'published', terms: { start_date: '2026-09-01', end_date: '2026-12-01' } } });
  rows.timetable_entries = [period('wednesday', 3), period('tuesday', 2)];
  rows.lessons = [{ timetable_entry_id: 'tuesday', lesson_date: '2026-10-20' }];
  const day = await teacherService.getTeacherToday(teacher, '2026-10-21', school);
  expect(day.schedule.map(e => e.id)).toEqual(['wednesday']);
  expect(day.completedLessonIds).toEqual([]);
  expect((day as any).unrecordedLessons).toEqual([expect.objectContaining({ entryId: 'wednesday', date: '2026-10-14' })]);
  expect(started.filter(t => t === 'timetable_entries')).toHaveLength(1);
  expect(started.filter(t => t === 'lessons')).toHaveLength(1);
});

it('reuses a matching quiz header while still reading safe questions', async () => {
  const known = { id: 'quiz', schoolId: school, title: 'Numbers' };
  const pack = await quizService.getQuizWithQuestions('quiz', { schoolId: school, cachedQuiz: known } as any);
  expect(started).toEqual(['learning_quiz_items']);
  expect(pack?.quiz).toBe(known);
});

it('does not reuse a header for a different quiz or school', async () => {
  rows.learning_quizzes = { id: 'quiz', school_id: school, title: 'Actual' };
  await quizService.getQuizWithQuestions('quiz', { schoolId: school, cachedQuiz: { id: 'quiz', schoolId: 'other-school' } } as any);
  expect(started).toContain('learning_quizzes');
});

it('loads homework roster, uploads and pupil names in the assignment read', async () => {
  rows.assignments = [{ id: 'assignment', title: 'Plants', status: 'published', class_id: 'class',
    roster: [{ id: 'paper', student_id: 'child', assignment_id: 'assignment', participation_status: 'expected', submission_status: 'submitted', teacher_review_status: 'unreviewed', pupil: { id: 'child', person: { first_name: 'Amari', last_name: 'Example' } } }], photos: [] }];
  const view = await learningCockpitService.getTeacherCockpit(teacher, school);
  expect(view.markingQueue).toHaveLength(1);
  expect(view.markingQueue[0].studentName).toBe('Amari Example');
  expect(started).toEqual(['assignments']);
  expect(calls).toContainEqual(['assignments', 'eq', ['roster.school_id', school]]);
  expect(calls).toContainEqual(['assignments', 'eq', ['photos.school_id', school]]);
});
