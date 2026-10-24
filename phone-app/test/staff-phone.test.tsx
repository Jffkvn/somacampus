import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const teacher = vi.hoisted(() => ({
  getSavedRegister: vi.fn(),
  recordDailyAttendance: vi.fn(),
}));
const lessons = vi.hoisted(() => ({ submitLesson: vi.fn() }));
vi.mock('@/modules/teacher/teacherService', () => ({ teacherService: teacher, clearTeacherTodayCache: vi.fn() }));
vi.mock('@/modules/teaching/lessonService', () => ({ submitLesson: lessons.submitLesson }));
const role = vi.hoisted(() => ({ value: 'teacher' }));
vi.mock('@/lib/authContext', () => ({ useAuth: () => ({ role: role.value, schoolId: 's1', user: { id: 'u1' } }) }));

import { OutboxStorageError, clearOutboxFor, dropItem, isNetworkError, keepLesson, keepRegister, outboxFor, resetOutboxForTests, sendAsCorrection, sendWaiting, type RegisterPayload } from '../src/outbox';
import { lessonStates } from '../src/screens/TeacherToday';
import { registerCounts } from '../src/screens/RegisterScreen';
import { EASIER_ON_COMPUTER, PHONE_TABS } from '../src/PhoneShell';
import { PHONE_ROLES } from '../src/usePhoneLayout';
import { PhoneOr } from '../src/PhoneOr';
import type { TimetableEntry } from '@/types/domain';

const register = (marks: Record<string, 'present' | 'absent' | 'late'>, extra: Partial<RegisterPayload> = {}): RegisterPayload => ({
  schoolId: 's1', classId: 'c1', className: 'Year 5 Blue', date: '2026-10-23', classTeacherId: 'e1', recordedByTeacherId: 'e1',
  records: Object.entries(marks).map(([studentId, status]) => ({ studentId, name: studentId.toUpperCase(), status })),
  ...extra,
});
const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });

describe('saving without signal', () => {
  beforeEach(() => {
    resetOutboxForTests();
    teacher.getSavedRegister.mockReset();
    teacher.recordDailyAttendance.mockReset();
    lessons.submitLesson.mockReset();
    setOnline(true);
  });

  it('keeps a register on the phone and sends it when the signal returns', async () => {
    setOnline(false);
    keepRegister('u1', register({ p1: 'present', p2: 'absent' }));
    await sendWaiting('u1');
    expect(teacher.recordDailyAttendance).not.toHaveBeenCalled();
    expect(outboxFor('u1')).toHaveLength(1);

    setOnline(true);
    teacher.getSavedRegister.mockResolvedValue(null);
    teacher.recordDailyAttendance.mockResolvedValue({ id: 'session' });
    await sendWaiting('u1');
    expect(teacher.recordDailyAttendance).toHaveBeenCalledWith(expect.objectContaining({ classId: 'c1', date: '2026-10-23',
      records: [{ studentId: 'p1', status: 'present' }, { studentId: 'p2', status: 'absent' }] }));
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('sends again after a run with nothing to send (the run is not left "busy")', async () => {
    await sendWaiting('u1');
    keepRegister('u1', register({ p1: 'present' }));
    teacher.getSavedRegister.mockResolvedValue(null);
    teacher.recordDailyAttendance.mockResolvedValue({ id: 'session' });
    await sendWaiting('u1');
    expect(teacher.recordDailyAttendance).toHaveBeenCalledTimes(1);
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('shows a register the office already took instead of overwriting it', async () => {
    keepRegister('u1', register({ p1: 'present', p2: 'absent' }));
    teacher.getSavedRegister.mockResolvedValue({ sessionId: 's', recordedByTeacherId: 'office', recordedByName: 'Joan Atim', recordedAt: '2026-10-23T08:10:00Z', statuses: { p1: 'present', p2: 'present' } });
    await sendWaiting('u1');
    expect(teacher.recordDailyAttendance).not.toHaveBeenCalled();
    const [item] = outboxFor('u1');
    expect(item).toMatchObject({ state: 'conflict', saved: { by: 'Joan Atim' } });

    // The teacher sends theirs as a correction of the version shown: only the changed pupil carries the reason.
    teacher.recordDailyAttendance.mockResolvedValue({ id: 's' });
    await sendAsCorrection(item.id, 'Went home sick');
    expect(teacher.recordDailyAttendance).toHaveBeenCalledWith(expect.objectContaining({
      records: [{ studentId: 'p1', status: 'present', correctionReason: undefined }, { studentId: 'p2', status: 'absent', correctionReason: 'Went home sick' }],
      expectedMarks: { p1: 'present', p2: 'present' },
    }));
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('a correction made on the phone is sent with the marks the teacher saw, for the database to check', async () => {
    keepRegister('u1', register({ p1: 'absent' }, { correction: { reason: 'Sent home', expected: { p1: 'present' } } }));
    teacher.getSavedRegister.mockResolvedValue({ sessionId: 's', recordedByTeacherId: 'e1', recordedByName: null, recordedAt: '2026-10-23T08:10:00Z', statuses: { p1: 'present' } });
    teacher.recordDailyAttendance.mockResolvedValue({ id: 's' });
    await sendWaiting('u1');
    expect(teacher.recordDailyAttendance).toHaveBeenCalledWith(expect.objectContaining({
      records: [{ studentId: 'p1', status: 'absent', correctionReason: 'Sent home' }], expectedMarks: { p1: 'present' },
    }));
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('a correction the database refuses because the office changed the register since is shown again, not lost', async () => {
    keepRegister('u1', register({ p1: 'absent' }, { correction: { reason: 'Sent home', expected: { p1: 'present' } } }));
    teacher.getSavedRegister
      .mockResolvedValueOnce({ sessionId: 's', recordedByTeacherId: 'e1', recordedByName: null, recordedAt: 't1', statuses: { p1: 'late' } })
      .mockResolvedValueOnce({ sessionId: 's', recordedByTeacherId: 'office', recordedByName: 'Joan Atim', recordedAt: 't2', statuses: { p1: 'late' } });
    teacher.recordDailyAttendance.mockRejectedValue(new Error('Register could not be saved: This register was changed after you last saw it. Look at the saved register again before sending yours.'));
    await sendWaiting('u1');
    expect(outboxFor('u1')[0]).toMatchObject({ state: 'conflict', saved: { by: 'Joan Atim', statuses: { p1: 'late' } }, message: expect.stringContaining('changed again') });

    // "Send mine" now corrects the version shown (late), and says so to the database.
    teacher.recordDailyAttendance.mockReset().mockResolvedValue({ id: 's' });
    await sendAsCorrection(outboxFor('u1')[0].id, 'Sent home sick');
    expect(teacher.recordDailyAttendance).toHaveBeenCalledWith(expect.objectContaining({ expectedMarks: { p1: 'late' } }));
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('nothing is called saved when the phone cannot store it', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('QuotaExceededError'); });
    expect(() => keepRegister('u1', register({ p1: 'present' }))).toThrow(OutboxStorageError);
    expect(() => keepLesson('u1', { timetableEntryId: 't', classId: 'c', schoolId: 's1', label: 'L', lessonDate: '2026-10-23', status: 'completed', whatWasTaught: '', visibleNote: '' })).toThrow(/could not keep/);
    expect(outboxFor('u1')).toHaveLength(0);
    setItem.mockRestore();
  });

  it('signing out stops a send already under way before its next write', async () => {
    keepRegister('u1', register({ p1: 'present' }));
    keepRegister('u1', register({ p1: 'present' }, { classId: 'c2', className: 'Year 3' }));
    let release!: (v: null) => void;
    teacher.getSavedRegister.mockImplementation(() => new Promise((r) => { release = r; }));
    teacher.recordDailyAttendance.mockResolvedValue({ id: 's' });
    const run = sendWaiting('u1');
    await Promise.resolve();
    clearOutboxFor('u1');
    release(null);
    await run;
    expect(teacher.recordDailyAttendance).not.toHaveBeenCalled();
    expect(teacher.getSavedRegister).toHaveBeenCalledTimes(1);
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('drops a register that matches what is already saved', async () => {
    keepRegister('u1', register({ p1: 'present' }));
    teacher.getSavedRegister.mockResolvedValue({ sessionId: 's', recordedByTeacherId: 'e1', recordedByName: null, recordedAt: null, statuses: { p1: 'present' } });
    await sendWaiting('u1');
    expect(teacher.recordDailyAttendance).not.toHaveBeenCalled();
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('keeps a refusal with the server\'s reason, and a lost connection as still waiting', async () => {
    const lesson = { timetableEntryId: 't1', classId: 'c1', schoolId: 's1', label: 'Science, Year 5', lessonDate: '2026-10-20', status: 'completed' as const, whatWasTaught: 'Plants', visibleNote: '' };
    keepLesson('u1', lesson);
    lessons.submitLesson.mockRejectedValueOnce(new Error('TypeError: Failed to fetch'));
    await sendWaiting('u1');
    expect(outboxFor('u1')[0].state).toBe('waiting');

    lessons.submitLesson.mockRejectedValueOnce(new Error('The lesson could not be recorded: This lesson has already been recorded for that day.'));
    await sendWaiting('u1');
    expect(outboxFor('u1')[0]).toMatchObject({ state: 'refused', message: expect.stringContaining('already been recorded') });
    // The lesson is sent with its own day, not the day it was sent.
    expect(lessons.submitLesson).toHaveBeenLastCalledWith(expect.objectContaining({ lessonDate: '2026-10-20', status: 'completed' }), expect.anything());
    dropItem(outboxFor('u1')[0].id);
    expect(outboxFor('u1')).toHaveLength(0);
  });

  it('only this person\'s items are seen or sent on a shared phone', async () => {
    keepRegister('someone-else', register({ p1: 'present' }));
    expect(outboxFor('u1')).toHaveLength(0);
    await sendWaiting('u1');
    expect(teacher.getSavedRegister).not.toHaveBeenCalled();
  });

  it('tells a lost connection from a refusal', () => {
    expect(isNetworkError(new Error('TypeError: Failed to fetch'))).toBe(true);
    expect(isNetworkError(new Error('Load failed'))).toBe(true);
    expect(isNetworkError(new Error('Only the teacher of this lesson can record it.'))).toBe(false);
  });
});

describe('teacher and head phone screens', () => {
  const entry = (id: string, start: string, end: string): TimetableEntry => ({
    id, timetableId: 't', schoolId: 's1', classId: 'c1', className: 'Year 5', subjectId: 'x', subjectName: id, teacherId: 'e1', teacherName: 'T',
    dayOfWeek: 5, startTime: start, endTime: end, studentCount: 10,
  });

  it('places each lesson: recorded, on this phone, note needed, now, next, later', () => {
    const day = [entry('a', '08:00', '08:40'), entry('b', '08:40', '09:20'), entry('c', '09:20', '10:00'), entry('d', '10:00', '10:40'), entry('e', '11:00', '11:40'), entry('f', '12:00', '12:40')];
    const s = lessonStates(day, ['a'], ['b'], '10:10');
    expect([...s.values()]).toEqual(['done', 'waiting', 'need', 'now', 'next', 'later']);
  });

  it('counts the register', () => {
    expect(registerCounts({ a: 'present', b: 'absent', c: 'late', d: 'present', e: 'excused' })).toEqual({ present: 2, absent: 1, late: 1 });
  });

  it('every role gets the phone frame, with its home first and Me last', () => {
    expect(PHONE_ROLES).toEqual(expect.arrayContaining(['parent', 'student', 'teacher', 'principal', 'admin', 'bursar']));
    expect(PHONE_TABS.admin!.map((t) => t.label)).toEqual(['Today', 'Waiting', 'Me']);
    expect(PHONE_TABS.bursar!.map((t) => t.label)).toEqual(['Fees', 'Money', 'Me']);
    expect(PHONE_TABS.teacher!.map((t) => t.label)).toEqual(['Today', 'Homework', 'Me']);
    expect(PHONE_TABS.principal!.map((t) => t.label)).toEqual(['Today', 'Waiting', 'Me']);
  });

  it('a shared page shows its phone screen only to the roles it suits', () => {
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    role.value = 'principal';
    const { unmount } = render(<MemoryRouter><PhoneOr phone={<p>phone</p>} desktop={<p>full page</p>} onlyFor={['teacher']} /></MemoryRouter>);
    expect(screen.getByText('full page')).toBeTruthy();
    unmount();
    role.value = 'teacher';
    render(<MemoryRouter initialEntries={['/x?desktop=1']}><PhoneOr phone={<p>phone</p>} desktop={<p>full page</p>} onlyFor={['teacher']} /></MemoryRouter>);
    expect(screen.getByText('full page')).toBeTruthy();
  });

  it('long and set-up pages carry the "easier on a computer" note; daily pages do not', () => {
    for (const p of ['/payroll', '/fees/setup', '/planning/timetable/builder', '/teaching/quizzes/new', '/teaching/quizzes/q1/edit', '/students/new', '/admissions', '/expenses'])
      expect(EASIER_ON_COMPUTER.some((r) => r.test(p))).toBe(true);
    for (const p of ['/admin/overview', '/teacher/today', '/students', '/fees', '/teaching/quizzes/q1/results', '/calendar', '/people/hr/leave'])
      expect(EASIER_ON_COMPUTER.some((r) => r.test(p))).toBe(false);
  });
});
