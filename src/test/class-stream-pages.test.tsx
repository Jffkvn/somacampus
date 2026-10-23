import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { orderSchoolYears } from '../lib/schoolYears';
import type { ClassDetailData } from '../modules/classes/classesService';
import type { StaffDossier } from '../types/domain';

const state = vi.hoisted(() => ({ role: 'principal' as string }));
const api = vi.hoisted(() => ({
  getStreamTeaching: vi.fn(),
  assignSubjectTeacher: vi.fn(),
  listClassTeacherOptions: vi.fn(),
  assignClassTeacher: vi.fn(),
}));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ schoolId: 'school-1', role: state.role }) }));
vi.mock('../modules/classes/classesService', () => ({ classesService: api }));

const { StreamPanel } = await import('../modules/classes/StreamPage');
const { TeacherThisYearCard } = await import('../modules/staff/TeacherThisYearCard');
const { ClassTeacherBadge } = await import('../modules/staff/ClassTeacherBadge');

const detail: ClassDetailData = {
  id: 'y5',
  schoolId: 'school-1',
  name: 'Year 5',
  stageLevel: 'Stage 5',
  capacity: 40,
  classTeacher: null,
  streams: [
    { id: 'blue', classId: 'y5', name: 'Blue', defaultRoom: 'Room 5B', capacity: 40, enrolledCount: 1, classTeacher: { id: 'ct1', teacherId: 'sarah', teacherName: 'Sarah Namukasa', employeeNumber: 'TCH-001' } },
    { id: 'green', classId: 'y5', name: 'Green', defaultRoom: null, capacity: 40, enrolledCount: 1, classTeacher: null },
  ],
  roster: [
    { enrolmentId: 'e1', studentId: 'amari', admissionNumber: 'GCC-2024-009', fullName: 'Amari Kyomugisha', gender: null, streamId: 'blue', streamName: 'Year 5 Blue', startDate: '2026-09-01', todayAttendanceStatus: 'present' },
    { enrolmentId: 'e2', studentId: 'calvin', admissionNumber: 'GCC-2026-0121', fullName: 'Calvin Mutebi', gender: null, streamId: 'green', streamName: 'Year 5 Green', startDate: '2026-09-01', todayAttendanceStatus: 'not_taken' },
  ],
  attendanceSummary: { totalEnrolled: 2, recordedCount: 1, presentCount: 1, absentCount: 0, lateCount: 0, excusedCount: 0, attendanceRate: 50 },
};

const teaching = [
  { subjectId: 'math', subjectName: 'Mathematics', teacher: { id: 'sarah', name: 'Sarah Namukasa' }, periodsPerWeek: 6, candidates: [{ id: 'sarah', name: 'Sarah Namukasa' }] },
  { subjectId: 'sci', subjectName: 'Science', teacher: null, periodsPerWeek: null, candidates: [{ id: 'david', name: 'David Musoke' }] },
  { subjectId: 'mus', subjectName: 'Music', teacher: null, periodsPerWeek: null, candidates: [] },
];

const renderPanel = (streamId: string | null = 'blue') =>
  render(
    <MemoryRouter>
      <StreamPanel detail={detail} streamId={streamId} onChanged={vi.fn()} />
    </MemoryRouter>,
  );

describe('Classes in school order', () => {
  it('KG first, then Year 1 to Year 6', () => {
    const years = orderSchoolYears([{ name: 'Year 6' }, { name: 'KG 2' }, { name: 'Year 1' }, { name: 'KG 1' }, { name: 'Year 10' }]);
    expect(years.map((y) => y.name)).toEqual(['KG 1', 'KG 2', 'Year 1', 'Year 6', 'Year 10']);
  });
});

describe('a stream page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.role = 'principal';
    api.getStreamTeaching.mockResolvedValue(teaching);
  });

  it('shows the class teacher, this stream’s pupils only, and each subject’s teacher', async () => {
    renderPanel();
    expect(screen.getByRole('link', { name: 'Sarah Namukasa' })).toHaveAttribute('href', '/staff/sarah');
    expect(screen.getByText('Pupils (1)')).toBeInTheDocument();
    expect(screen.getByText('Amari Kyomugisha')).toBeInTheDocument();
    expect(screen.queryByText('Calvin Mutebi')).not.toBeInTheDocument();
    expect(await screen.findByLabelText('Teacher for Mathematics')).toHaveValue('sarah');
    expect(screen.getByLabelText('Teacher for Science')).toHaveValue('');
    expect(screen.getByText(/No teacher has Music for Year 5 ticked/)).toBeInTheDocument();
    expect(api.getStreamTeaching).toHaveBeenCalledWith('school-1', 'y5', 'blue');
  });

  it('the register opens on this stream', () => {
    renderPanel();
    expect(screen.getByRole('link', { name: /Take morning register/ })).toHaveAttribute('href', '/teaching/classes/y5/attendance?stream=blue');
  });

  it('choosing a subject teacher saves at once', async () => {
    api.assignSubjectTeacher.mockResolvedValue(undefined);
    renderPanel();
    fireEvent.change(await screen.findByLabelText('Teacher for Science'), { target: { value: 'david' } });
    await waitFor(() => expect(api.assignSubjectTeacher).toHaveBeenCalledWith('y5', 'blue', 'sci', 'david'));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('a refusal is shown in the school’s plain words', async () => {
    api.assignSubjectTeacher.mockRejectedValue(new Error("David Musoke's profile does not include Science for Year 5. Tick it on the teacher's profile first."));
    renderPanel();
    fireEvent.change(await screen.findByLabelText('Teacher for Science'), { target: { value: 'david' } });
    expect(await screen.findByRole('alert')).toHaveTextContent("profile does not include Science for Year 5");
  });

  it('a teacher already looking after another stream cannot be chosen as class teacher', async () => {
    api.listClassTeacherOptions.mockResolvedValue([
      { id: 'sarah', name: 'Sarah Namukasa', classTeacherOf: { classId: 'y5', streamId: 'blue', label: 'Year 5 Blue' } },
      { id: 'david', name: 'David Musoke', classTeacherOf: { classId: 'y6', streamId: 'b6', label: 'Year 6 Blue' } },
      { id: 'joan', name: 'Joan Atim', classTeacherOf: null },
    ]);
    api.assignClassTeacher.mockResolvedValue('ct-new');
    renderPanel('green');
    fireEvent.click(screen.getByRole('button', { name: 'Choose class teacher' }));
    const select = await screen.findByLabelText('Class teacher of Year 5 Green');
    await waitFor(() => expect(within(select).getByRole('option', { name: 'David Musoke (class teacher of Year 6 Blue)' })).toBeDisabled());
    fireEvent.change(select, { target: { value: 'joan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.assignClassTeacher).toHaveBeenCalledWith('school-1', 'y5', 'green', 'joan'));
  });

  it('teachers see who teaches what but cannot change it', async () => {
    state.role = 'teacher';
    renderPanel();
    expect(await screen.findByRole('link', { name: 'Sarah Namukasa', hidden: false })).toBeInTheDocument();
    expect(screen.queryByLabelText('Teacher for Mathematics')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /class teacher/ })).not.toBeInTheDocument();
  });
});

describe('the teacher’s profile', () => {
  const dossier = {
    classTeacherOf: [{ classId: 'y5', streamId: 'blue', label: 'Year 5 Blue' }],
    activeAllocations: [
      { id: 'a1', classId: 'y5', className: 'Year 5', streamId: 'blue', streamName: 'Blue', subjectId: 'math', subjectName: 'Mathematics', status: 'approved', effectiveFrom: '2026-10-20', effectiveTo: null },
      { id: 'a2', classId: 'y4', className: 'Year 4', streamId: 'b4', streamName: 'Blue', subjectId: 'math', subjectName: 'Mathematics', status: 'approved', effectiveFrom: '2026-10-20', effectiveTo: null },
      { id: 'a3', classId: 'y3', className: 'Year 3', streamId: null, streamName: null, subjectId: 'eng', subjectName: 'English', status: 'archived', effectiveFrom: '2026-01-01', effectiveTo: '2026-09-01' },
    ],
  } as unknown as StaffDossier;

  it('lists what they teach now, each class linking to its stream page', () => {
    render(<MemoryRouter><TeacherThisYearCard dossier={dossier} /></MemoryRouter>);
    // Once as class teacher, once under Mathematics; both open the stream page.
    const y5 = screen.getAllByRole('link', { name: 'Year 5 Blue' });
    expect(y5).toHaveLength(2);
    y5.forEach((link) => expect(link).toHaveAttribute('href', '/classes/y5/streams/blue'));
    expect(screen.getByRole('link', { name: 'Year 4 Blue' })).toHaveAttribute('href', '/classes/y4/streams/b4');
    expect(screen.getByText('Class teacher of')).toBeInTheDocument();
    expect(screen.queryByText('English:')).not.toBeInTheDocument();
  });

  it('says nothing about class teaching when they are not a class teacher', () => {
    render(<MemoryRouter><TeacherThisYearCard dossier={{ ...dossier, classTeacherOf: [] }} /></MemoryRouter>);
    expect(screen.queryByText(/class teacher/i)).not.toBeInTheDocument();
    const { container } = render(<MemoryRouter><ClassTeacherBadge classes={[]} compact /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });

  it('the staff list badge names the stream', () => {
    render(<MemoryRouter><ClassTeacherBadge classes={dossier.classTeacherOf} compact /></MemoryRouter>);
    expect(screen.getByRole('img', { name: 'Class teacher, Year 5 Blue' })).toBeInTheDocument();
  });
});
