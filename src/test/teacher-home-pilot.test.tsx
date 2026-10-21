import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { TeacherTodayViewModel } from '../types/domain';

const mock = vi.hoisted(() => ({
  auth: { user: { id: 'teacher-user', email: 'teacher@example.test' }, schoolId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' as string | null },
  today: vi.fn(), roster: vi.fn(), save: vi.fn(), clock: vi.fn(), cockpit: vi.fn(),
}));
vi.mock('../lib/authContext', () => ({ useAuth: () => mock.auth }));
vi.mock('../modules/auth/staffIdentity', () => ({ resolveMyStaffIdentity: vi.fn(async (schoolId: string) => ({ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', schoolId, firstName: 'Sarah', lastName: '', teachingLevel: 'primary' })) }));
vi.mock('../lib/useSchoolIdentity', () => ({ useSchoolIdentity: () => ({ schoolId: mock.auth.schoolId, name: 'Pilot School', status: 'verified', error: null }) }));
vi.mock('../modules/teacher/teacherService', () => ({ teacherService: { getTeacherToday: mock.today, getClassStudents: mock.roster, recordDailyAttendance: mock.save, clockIn: mock.clock } }));
vi.mock('../modules/learning/learningCockpitService', () => ({ learningCockpitService: { getTeacherCockpit: mock.cockpit } }));
import { TeacherTodayPage } from '../modules/teacher/TeacherTodayPage';

function model(): TeacherTodayViewModel {
  const entry = { id: 'lesson-1', timetableId: 'tt', schoolId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', classId: 'class-a', className: 'Year 3 Blue', subjectId: 'science', subjectName: 'Science', teacherId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', teacherName: 'Sarah', studentCount: 1, dayOfWeek: 2 as const, startTime: '15:00', endTime: '15:40' };
  return { teacherId: entry.teacherId, teacherName: 'Sarah', date: '2026-10-13', dayLabel: 'Tuesday, 13 October', clockInStatus: { isClockedIn: false }, schedule: [entry], activeTimetableEntry: entry, completedLessonIds: [], dailyEvents: [], classResponsibilities: [{ classId: 'class-a', className: 'Year 3 Blue', studentCount: 1, classTeacherId: entry.teacherId, classTeacherName: 'Sarah', effectiveFrom: '2026-09-01', isCurrentUserClassTeacher: true }] };
}
const renderHome = () => render(<MemoryRouter><TeacherTodayPage /></MemoryRouter>);
const openRegister = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /take attendance|record daily class attendance|view or correct attendance/i }));
};

beforeEach(() => {
  vi.clearAllMocks();
  mock.auth.schoolId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  mock.today.mockResolvedValue(model());
  mock.roster.mockResolvedValue([{ id: 'pupil-real', name: 'Real Pupil', admissionNumber: 'P001', status: 'present' }]);
  mock.cockpit.mockResolvedValue({ markingQueue: [], atRisk: [], stats: { toMark: 0, overdueMissing: 0, atRiskStudents: 0 } });
  mock.save.mockResolvedValue({ id: 'session', totalStudents: 1, presentCount: 1, absentCount: 0, lateCount: 0, excusedCount: 0 });
});
afterEach(cleanup);

describe('Teacher home for a physical-school pilot', () => {
  it('shows the teaching day before assessment follow-ups and uses school identity', async () => {
    renderHome();
    // Today's lessons list comes before the follow-ups lower down.
    const lesson = await screen.findByRole('heading', { name: /Today.s lessons/i });
    expect(await screen.findByText(/Year 3 Blue · Science/i)).toBeInTheDocument();
    const followUps = await screen.findByText(/work to mark|marking queue/i);
    expect(lesson.compareDocumentPosition(followUps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Pilot School')).toBeInTheDocument();
    expect(screen.queryByText("Grace's Cambridge Centre")).not.toBeInTheDocument();
  });

  it('fails closed on a roster error instead of retaining demo pupils', async () => {
    mock.roster.mockRejectedValue(new Error('Register connection failed'));
    renderHome(); await openRegister();
    expect(await screen.findByText(/Register connection failed/)).toBeInTheDocument();
    expect(screen.queryByText('John Okello')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save.*attendance/i })).toBeDisabled();
    expect(mock.save).not.toHaveBeenCalled();
  });

  it('blocks an empty roster and never saves an empty daily register', async () => {
    mock.roster.mockResolvedValue([]);
    renderHome(); await openRegister();
    expect(await screen.findByText(/no pupils.*enrolled|no enrolled pupils/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save.*attendance/i })).toBeDisabled();
  });

  it('saves only loaded pupils against the authenticated school', async () => {
    renderHome(); await openRegister();
    await screen.findByText('Real Pupil');
    fireEvent.click(screen.getByRole('button', { name: /save.*attendance/i }));
    await waitFor(() => expect(mock.save).toHaveBeenCalledOnce());
    expect(mock.save.mock.calls[0][0]).toMatchObject({ schoolId: mock.auth.schoolId, classId: 'class-a', records: [{ studentId: 'pupil-real', status: 'present' }] });
    expect(mock.roster).toHaveBeenCalledWith('class-a', undefined, '2026-10-13', mock.auth.schoolId);
  });

  it('cannot load or save a teacher day without a school context', async () => {
    mock.auth.schoolId = null;
    renderHome();
    expect(await screen.findByText(/no school.*sign|school.*unavailable/i)).toBeInTheDocument();
    expect(mock.today).not.toHaveBeenCalled();
    expect(mock.save).not.toHaveBeenCalled();
  });

  it('shows clock-in errors instead of leaving an unexplained unchanged button', async () => {
    mock.clock.mockRejectedValue(new Error('Clock-in could not be saved'));
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: /clock in/i }));
    expect(await screen.findByText('Clock-in could not be saved')).toBeInTheDocument();
  });

  it('does not label an ended but unrecorded lesson as Done', async () => {
    const day = model();
    day.date = new Date().toLocaleDateString('en-CA');
    day.activeTimetableEntry = undefined;
    day.schedule[0].startTime = '00:00'; day.schedule[0].endTime = '00:01';
    mock.today.mockResolvedValue(day);
    renderHome();
    await screen.findByText(/today.s lessons|my teaching timetable/i);
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(await screen.findByText(/lesson note needed|not recorded/i)).toBeInTheDocument();
  });
  it('preserves existing pupil remarks by sending correction reasons separately', async () => {
    const day = model();
    day.classResponsibilities[0].todayDailyAttendance = { sessionId: 'session', isRecorded: true, recordedByTeacherId: day.teacherId,
      isRecordedByClassTeacher: true, totalStudents: 1, presentCount: 1, absentCount: 0, lateCount: 0, excusedCount: 0 };
    mock.today.mockResolvedValue(day);
    renderHome(); await openRegister();
    fireEvent.click(await screen.findByRole('button', { name: 'Real Pupil — mark absent' }));
    fireEvent.change(screen.getByLabelText('Reason for attendance changes'), { target: { value: 'School office confirmed absence' } });
    fireEvent.click(screen.getByRole('button', { name: /save.*attendance/i }));
    await waitFor(() => expect(mock.save).toHaveBeenCalledOnce());
    expect(mock.save.mock.calls[0][0].records[0]).toMatchObject({ correctionReason: 'School office confirmed absence' });
    expect(mock.save.mock.calls[0][0].records[0].remarks).toBeUndefined();
  });

  it('a previous school save cannot close a newly loaded school register', async () => {
    let finishSave!: (value: unknown) => void;
    mock.save.mockReturnValue(new Promise(resolve => { finishSave = resolve; }));
    const view = renderHome(); await openRegister(); await screen.findByText('Real Pupil');
    fireEvent.click(screen.getByRole('button', { name: /save.*attendance/i }));
    await waitFor(() => expect(mock.save).toHaveBeenCalledOnce());
    mock.auth.schoolId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    mock.roster.mockResolvedValue([{ id: 'pupil-new', name: 'New School Pupil', admissionNumber: 'B001', status: 'present' }]);
    view.rerender(<MemoryRouter><TeacherTodayPage /></MemoryRouter>);
    await openRegister(); await screen.findByText('New School Pupil');
    finishSave({ id: 'old-session', totalStudents: 1, presentCount: 1, absentCount: 0, lateCount: 0, excusedCount: 0 });
    await waitFor(() => expect(screen.getByText('New School Pupil')).toBeInTheDocument());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

});
