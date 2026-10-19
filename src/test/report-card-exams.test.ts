import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: mockFrom } }));
// This suite tests the database path against the stubbed Supabase above.
vi.mock('../lib/noLiveDatabase', () => ({ noLiveDatabase: () => false }));

import { reportCardService, currentAcademicWindow } from '../modules/learning/reportCardService';

let tableResponses: Record<string, unknown> = {};
const builderFor = (table: string) => {
  const respond = () => Promise.resolve(tableResponses[table] ?? { data: null, error: null });
  const b: any = {};
  for (const m of ['select', 'eq', 'in', 'gte', 'lte', 'order', 'limit']) b[m] = () => b;
  b.maybeSingle = () => respond();
  b.then = (res: any, rej: any) => respond().then(res, rej);
  return b;
};

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
  mockFrom.mockImplementation((table: string) => builderFor(table));
  tableResponses = {
    students: { data: { id: 'stu-1', admission_number: 'TST-2026-0031', person: { first_name: 'Amina', last_name: 'Nakato' } }, error: null },
    learning_results: {
      data: [
        { id: 'lr-eng', score: 81, max_score: 100, result_source: 'score', marked_at: '2026-10-14T15:00:00Z' },
        { id: 'lr-mat', score: 88, max_score: 100, result_source: 'score', marked_at: '2026-10-15T15:00:00Z' },
      ],
      error: null,
    },
    exam_marks: {
      data: [
        { learning_result_id: 'lr-eng', sitting: { title: 'Mid-term exam: English', subjects: { name: 'English' } } },
        { learning_result_id: 'lr-mat', sitting: { title: 'Mid-term exam: Mathematics', subjects: { name: 'Mathematics' } } },
      ],
      error: null,
    },
    student_attendance_records: {
      data: [{ status: 'present' }, { status: 'present' }, { status: 'late' }, { status: 'absent' }],
      error: null,
    },
    grading_scales: {
      data: {
        id: 'gs-1', school_id: 'school-1', name: 'Cambridge-style', formula: 'mean', rounding: 'whole',
        bands: [
          { minPct: 80, maxPct: 100, grade: 'A', points: 2 },
          { minPct: 0, maxPct: 79, grade: 'B', points: 3 },
        ],
      },
      error: null,
    },
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('report card from exam marks', () => {
  it('puts exam marks under their subject with the exam name, a grade and attendance', async () => {
    const card = await reportCardService.buildForStudent({
      studentIdOrEmail: '0c7df144-efff-5c07-b584-9c0345cf0404', schoolId: 'school-1', schoolName: 'Test School',
      termLabel: 'Term 1, 2026-2027', fromIso: '2026-09-01', toIso: '2026-12-18',
    });
    const names = card.subjects.map((s) => s.subjectName).sort();
    expect(names).toEqual(['English', 'Mathematics']);
    const maths = card.subjects.find((s) => s.subjectName === 'Mathematics')!;
    expect(maths.assessments[0].title).toBe('Mid-term exam');
    expect(maths.grade).toBe('A');
    expect(card.attendance.presentDays).toBe(3);
    expect(card.attendance.absentDays).toBe(1);
  });

  it('labels the report with the current term, not just the year', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-18T09:00:00Z'));
    tableResponses.academic_years = { data: { id: 'ay-1', name: 'Academic Year 2026-2027', start_date: '2026-09-01', end_date: '2027-07-15' }, error: null };
    tableResponses.terms = {
      data: [
        { name: 'Term 1', start_date: '2026-09-01', end_date: '2026-12-18' },
        { name: 'Term 2', start_date: '2027-01-05', end_date: '2027-04-02' },
      ],
      error: null,
    };
    try {
      await expect(currentAcademicWindow('school-1')).resolves.toEqual({
        fromIso: '2026-09-01', toIso: '2026-12-18', termLabel: 'Term 1, 2026-2027',
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
