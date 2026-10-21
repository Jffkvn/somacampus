import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { toDayOfWeek, toHHMM, toLocalYYYYMMDD } from '../modules/teacher/scheduleUtils';
import { teacherService } from '../modules/teacher/teacherService';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  supabase: { from: mockFrom },
}));

describe('teacher live schedule helpers (Task 3 RED)', () => {
  it('maps ISO dates to Mon1..Sun7 day_of_week', () => {
    // 2026-09-03 is a Thursday -> 4
    expect(toDayOfWeek('2026-09-03')).toBe(4);
    // 2026-09-07 is a Monday -> 1
    expect(toDayOfWeek('2026-09-07')).toBe(1);
    // 2026-09-06 is a Sunday -> 7
    expect(toDayOfWeek('2026-09-06')).toBe(7);
    // 2026-09-05 is a Saturday -> 6
    expect(toDayOfWeek('2026-09-05')).toBe(6);
  });

  it('extracts HH:MM from TIME columns', () => {
    expect(toHHMM('08:00:00')).toBe('08:00');
    expect(toHHMM('13:05:00')).toBe('13:05');
    expect(toHHMM('09:00')).toBe('09:00');
  });

  it('formats local YYYY-MM-DD', () => {
    expect(toLocalYYYYMMDD(new Date(2026, 8, 3))).toBe('2026-09-03');
    expect(toLocalYYYYMMDD(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('teacher mock-branch schedule characterization (Task 3)', () => {
  it('mock branch still serves the Mathematics period owned by David', async () => {
    const vm = await teacherService.getTeacherToday('teacher-sarah-01', '2026-09-03');
    expect(vm.schedule.length).toBeGreaterThanOrEqual(1);
    const mathPeriod = vm.schedule.find((s) => s.subjectName === 'Mathematics');
    expect(mathPeriod).toBeDefined();
    expect(mathPeriod?.teacherName).toBe('Mr. David Musoke');
    // Schedule entries carry no daily-attendance props (those live on classResponsibilities)
    vm.schedule.forEach((entry) => {
      expect(entry).not.toHaveProperty('todayDailyAttendance');
      expect(entry).not.toHaveProperty('attendanceSessionId');
    });
  });
});

describe('teacher live schedule branch (Task 3 follow-up, supabase mocked)', () => {
  const TEACHER_UUID = '99999999-9999-9999-9999-999999999991';
  const SCHOOL_ID = '22222222-2222-2222-2222-222222222222';
  const CLASS_ID = '55555555-5555-5555-5555-555555555551';

  // Minimal thenable query-builder stub: every chain method returns the builder.
  let tableResponses: Record<string, unknown> = {};
  let filters: Array<{ table: string; method: string; args: unknown[] }> = [];
  const builderFor = (table: string) => {
    const respond = () => {
      const r: any = tableResponses[table];
      if (r instanceof Error) return Promise.reject(r);
      return Promise.resolve(r ?? { data: null, error: null });
    };
    const builder: any = {};
    builder.select = () => builder;
    builder.eq = (...args: unknown[]) => { filters.push({ table, method: 'eq', args }); return builder; };
    builder.order = () => builder;
    builder.limit = () => builder;
    builder.lte = (...args: unknown[]) => { filters.push({ table, method: 'lte', args }); return builder; };
    builder.in = () => builder;
    for (const method of ['gte', 'lt']) builder[method] = (...args: unknown[]) => { filters.push({ table, method, args }); return builder; };
    builder.is = () => builder;
    builder.maybeSingle = () => respond();
    builder.then = (resolve: any, reject: any) => respond().then(resolve, reject);
    return builder;
  };

  const liveRows = () => [
    {
      id: 'tte-live-001',
      timetable_id: 'tt-live-1',
      class_id: CLASS_ID,
      stream_id: null,
      subject_id: 'subj-math',
      teacher_id: TEACHER_UUID,
      room_name: 'Room A',
      day_of_week: 4,
      start_time: '08:00:00',
      end_time: '09:00:00',
      timetables: { is_active: true, status: 'published', school_id: SCHOOL_ID, terms: { start_date: '2019-01-01', end_date: '2030-12-31' } },
      subjects: { id: 'subj-math', name: 'Mathematics' },
      classes: { id: CLASS_ID, name: 'Stage 5' },
      streams: null,
      // people as object form
      teacher: { id: TEACHER_UUID, people: { first_name: 'Sarah', last_name: 'Namukasa' } },
    },
    {
      id: 'tte-live-002',
      timetable_id: 'tt-live-1',
      class_id: CLASS_ID,
      stream_id: null,
      subject_id: 'subj-eng',
      teacher_id: TEACHER_UUID,
      room_name: 'Room B',
      day_of_week: 4,
      start_time: '10:00:00',
      end_time: '11:00:00',
      timetables: { is_active: true, status: 'published', school_id: SCHOOL_ID, terms: { start_date: '2019-01-01', end_date: '2030-12-31' } },
      // subjects/classes/people as array form
      subjects: [{ id: 'subj-eng', name: 'English' }],
      classes: [{ id: CLASS_ID, name: 'Stage 5' }],
      streams: null,
      teacher: [{ id: TEACHER_UUID, people: [{ first_name: 'David', last_name: 'Musoke' }] }],
    },
  ];

  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key');
    mockFrom.mockImplementation((table: string) => builderFor(table));
    filters = [];
    tableResponses = {
      employees: { data: null, error: null },
      class_teachers: { data: [], error: null },
      timetable_entries: { data: liveRows(), error: null },
      teacher_attendance: { data: null, error: null },
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('maps live rows (object + array join forms) with HH:MM and no curriculumPosition', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 3, 7, 30, 0)); // 07:30 local, before both periods
    const today = toLocalYYYYMMDD(new Date());

    const vm = await teacherService.getTeacherToday(TEACHER_UUID, today, SCHOOL_ID);

    expect(vm.schedule).toHaveLength(2);
    const [first, second] = vm.schedule;
    expect(first.id).toBe('tte-live-001');
    expect(first.subjectName).toBe('Mathematics');
    expect(first.teacherName).toBe('Sarah Namukasa');
    expect(first.startTime).toBe('08:00');
    expect(first.endTime).toBe('09:00');
    expect(first.schoolId).toBe(SCHOOL_ID);
    expect(second.id).toBe('tte-live-002');
    expect(second.subjectName).toBe('English');
    expect(second.teacherName).toBe('David Musoke');
    expect(second.startTime).toBe('10:00');
    expect(second.endTime).toBe('11:00');
    vm.schedule.forEach((entry) => {
      expect(entry).not.toHaveProperty('curriculumPosition');
      expect(entry).not.toHaveProperty('todayDailyAttendance');
      expect(entry).not.toHaveProperty('attendanceSessionId');
    });
    // At 07:30 today both periods are upcoming -> first upcoming wins
    expect(vm.activeTimetableEntry?.id).toBe('tte-live-001');
  });

  it('selects the upcoming period when viewing today mid-morning', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 3, 9, 30, 0)); // 09:30 local, first period over
    const today = toLocalYYYYMMDD(new Date());

    const vm = await teacherService.getTeacherToday(TEACHER_UUID, today, SCHOOL_ID);
    expect(vm.schedule).toHaveLength(2);
    expect(vm.activeTimetableEntry?.id).toBe('tte-live-002');
  });

  it('uses schedule[0] for a past Thursday after filtering the shared weekly rows', async () => {
    const vm = await teacherService.getTeacherToday(TEACHER_UUID, '2020-01-02', SCHOOL_ID);
    expect(vm.schedule).toHaveLength(2);
    expect(vm.activeTimetableEntry?.id).toBe('tte-live-001');
    expect(vm.schedule.every(e => e.dayOfWeek === 4)).toBe(true);
  });

  it('serves an honest empty schedule on empty rows (no fixture fallback)', async () => {
    tableResponses.timetable_entries = { data: [], error: null };
    const vm = await teacherService.getTeacherToday(TEACHER_UUID, '2020-01-02', SCHOOL_ID);
    expect(vm.schedule).toHaveLength(0);
    expect(vm.activeTimetableEntry).toBeUndefined();
  });

  it('rejects a failed timetable read rather than showing an empty or fixture schedule', async () => {
    tableResponses.timetable_entries = new Error('timetable read failed');
    await expect(teacherService.getTeacherToday(TEACHER_UUID, '2020-01-02', SCHOOL_ID))
      .rejects.toThrow('timetable read failed');
  });

  it('rejects a PostgREST timetable error rather than treating it as no lessons', async () => {
    tableResponses.timetable_entries = { data: null, error: { message: 'permission denied' } };
    await expect(teacherService.getTeacherToday(TEACHER_UUID, '2026-09-03', SCHOOL_ID))
      .rejects.toThrow('Published timetable could not be loaded: permission denied');
  });

  it('rejects an unresolved school without using the pilot school', async () => {
    await expect(teacherService.getTeacherToday(TEACHER_UUID, '2026-09-03'))
      .rejects.toThrow('No school is linked to this staff account');
    expect(filters.some(filter => filter.table === 'timetable_entries')).toBe(false);
  });

  it('queries only the selected school, published own timetable and selected-day lesson records', async () => {
    const date = '2026-09-03';
    await teacherService.getTeacherToday(TEACHER_UUID, date, SCHOOL_ID);
    for (const [column, value] of [['timetables.school_id', SCHOOL_ID], ['timetables.status', 'published'], ['teacher_id', TEACHER_UUID]]) {
      expect(filters).toContainEqual({ table: 'timetable_entries', method: 'eq', args: [column, value] });
    }
    // The lesson's own day, not when it was saved (late records must not tick today's lesson).
    expect(filters).toContainEqual({ table: 'lessons', method: 'gte', args: ['lesson_date', '2026-08-27'] });
    expect(filters).toContainEqual({ table: 'lessons', method: 'lte', args: ['lesson_date', date] });
    expect(filters.some((f) => f.table === 'lessons' && f.args[0] === 'submitted_at')).toBe(false);
    expect(filters).toContainEqual({ table: 'lessons', method: 'eq', args: ['school_id', SCHOOL_ID] });
  });

  it('skips rows with invalid dayOfWeek and guards empty people', async () => {
    tableResponses.timetable_entries = {
      data: [
        { ...liveRows()[0], day_of_week: 9 },
        { ...liveRows()[1], teacher: { id: TEACHER_UUID, people: {} } },
      ],
      error: null,
    };
    const vm = await teacherService.getTeacherToday(TEACHER_UUID, '2020-01-02', SCHOOL_ID);
    expect(vm.schedule).toHaveLength(1);
    expect(vm.schedule[0].id).toBe('tte-live-002');
    expect(vm.schedule[0].teacherName).toBe('Teacher');
  });
});
