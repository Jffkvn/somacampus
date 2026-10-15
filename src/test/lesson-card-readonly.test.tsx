import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const m = vi.hoisted(() => ({ ctx: vi.fn(), recorded: vi.fn(), me: vi.fn(), role: 'teacher' }));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ role: m.role }) }));
vi.mock('../modules/teaching/lessonService', () => ({ getLessonContext: m.ctx, getRecordedLesson: m.recorded, submitLesson: vi.fn() }));
vi.mock('../modules/auth/identity', () => ({ resolveMyEmployeeId: m.me }));
vi.mock('../modules/teacher/attendanceCoverage', () => ({ getDailyAttendanceCoverage: async () => ({ covered: false }) }));
vi.mock('../modules/planning/LessonPlanTicks', () => ({ LessonPlanTicks: () => <p>plan ticks</p> }));
vi.mock('../modules/teaching/LessonNoteHelpers', () => ({ LessonNoteHelpers: () => <p>note helpers</p> }));

import { LessonCockpitPage } from '../modules/teaching/LessonCockpitPage';

const context = { schoolId: 's', classId: 'c', subjectId: 'm', teacherId: 'teacher-1', teacherName: 'Sarah Namukasa', className: 'Year 2', subjectName: 'Mathematics',
  startTime: '00:00', endTime: '23:59', date: '2026-10-15', curriculum: { framework: 'x', level: 'Year 2', topic: 'Maths', objective: '' } };
const open = () => render(<MemoryRouter initialEntries={['/teaching/classes/c/lessons/e1']}><Routes><Route path="/teaching/classes/:classId/lessons/:lessonId" element={<LessonCockpitPage />} /></Routes></MemoryRouter>);

beforeEach(() => { m.ctx.mockResolvedValue(context); m.recorded.mockResolvedValue(null); m.role = 'teacher'; });

describe('lesson card: who records, who reads', () => {
  it('gives the lesson\'s own teacher the form', async () => {
    m.me.mockResolvedValue('teacher-1');
    open();
    expect(await screen.findByRole('button', { name: /Record lesson/ })).toBeDefined();
  });
  it('shows another teacher a read-only card with no form', async () => {
    m.me.mockResolvedValue('teacher-2');
    open();
    expect(await screen.findByText('Not recorded yet')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Record lesson/ })).toBeNull();
  });
  it('lets the principal record for an absent teacher, saying it will be marked as theirs', async () => {
    m.role = 'principal';
    m.me.mockResolvedValue(null);
    open();
    expect(await screen.findByRole('button', { name: /Record lesson/ })).toBeDefined();
    expect(screen.getByText(/You are recording this lesson for Sarah Namukasa/)).toBeDefined();
    expect(screen.getByText(/recorded by the principal/)).toBeDefined();
  });
  it('marks a record made by the principal', async () => {
    m.role = 'principal';
    m.me.mockResolvedValue(null);
    m.recorded.mockResolvedValue({ status: 'completed', whatWasTaught: null, visibleNote: 'Teacher absent', recordedLate: false, submittedAt: null, recordedByRole: 'principal', goals: [] });
    open();
    expect(await screen.findByText('Recorded by the principal, not by Sarah Namukasa.')).toBeDefined();
  });
  it('shows the record, not a form, once the lesson is recorded (also to its teacher)', async () => {
    m.me.mockResolvedValue('teacher-1');
    m.recorded.mockResolvedValue({ status: 'struggled', whatWasTaught: 'Adding', visibleNote: 'Needs practice', recordedLate: true, submittedAt: '2026-10-15T10:00:00Z', recordedByRole: 'teacher', goals: [{ code: '2Ni.04', description: 'Add.' }] });
    open();
    expect(await screen.findByText('Lesson record')).toBeDefined();
    expect(screen.getByText('Recorded late')).toBeDefined();
    expect(screen.getByText('Class struggled')).toBeDefined();
    expect(screen.getByText('2Ni.04')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Record lesson/ })).toBeNull();
  });
});
