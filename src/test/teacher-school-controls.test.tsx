import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { UserRole } from '../config/permissions';
import { hasPermission } from '../config/permissions';
import { canAccessPath } from '../lib/teacherPrivacy';
import { navigationFor } from '../config/navigation';

const mocks = vi.hoisted(() => ({
  role: 'teacher' as UserRole,
  schoolId: 'school-current' as string | null,
  from: vi.fn(), week: vi.fn(), preferences: vi.fn(), policies: vi.fn(),
  officialSubjects: vi.fn(), allocations: vi.fn(),
  events: vi.fn(), classIds: vi.fn(), seed: vi.fn(), create: vi.fn(), update: vi.fn(), cancel: vi.fn(),
}));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({
  role: mocks.role, schoolId: mocks.schoolId, user: { id: 'viewer', email: 'teacher@school.test' },
}) }));
vi.mock('../lib/supabase', () => ({ supabase: { from: mocks.from } }));
vi.mock('../modules/teacher/teacherService', () => ({ teacherService: { getTeacherWeek: mocks.week } }));
vi.mock('../modules/planning/timetablePolicyService', () => ({ timetablePolicyService: {
  getSubjectPreferences: mocks.preferences, getPolicies: mocks.policies,
  getOfficialTeachingSubjects: mocks.officialSubjects, getTeachingAllocations: mocks.allocations,
} }));
vi.mock('../modules/calendar/calendarService', () => ({ calendarService: {
  getCalendarEvents: mocks.events, resolveViewerClassIds: mocks.classIds,
  seedDefaultEvents: mocks.seed, createCalendarEvent: mocks.create,
  updateCalendarEvent: mocks.update, deleteCalendarEvent: mocks.cancel,
} }));

import { TimetableDraftPage } from '../modules/planning/TimetableDraftPage';
import { SchoolCalendarPage } from '../modules/calendar/SchoolCalendarPage';

function visibleLinks(role: UserRole, teachesOnline = false) {
  return navigationFor(role, 'primary', { teachesOnline })
    .flatMap(g => g.subItems ? g.subItems : [{ label: g.label, href: g.href }]);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.role = 'teacher';
  mocks.schoolId = 'school-current';
  mocks.week.mockResolvedValue([{ id: 'lesson', dayOfWeek: 1, startTime: '08:30', endTime: '09:10',
    subjectName: 'Science', className: 'Year 3 Blue', roomName: 'Room 2' }]);
  mocks.classIds.mockResolvedValue(['class-own']);
  mocks.events.mockResolvedValue([]);
  for (const load of [mocks.preferences, mocks.policies, mocks.officialSubjects, mocks.allocations]) load.mockResolvedValue([]);
  mocks.from.mockImplementation(() => {
    const q: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'neq', 'is', 'order', 'limit']) q[method] = () => q;
    q.then = (resolve: (value: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve);
    return q;
  });
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('teacher school controls', () => {
  it.each(['allocation', 'solver'] as const)('direct timetable renders only the teacher published lessons when %s is requested', async (initialView) => {
    render(<MemoryRouter><TimetableDraftPage initialView={initialView} /></MemoryRouter>);
    await screen.findByText('Year 3 Blue');
    expect(screen.getByText('Science')).toBeDefined();
    for (const label of [/Teaching Allocations/i, /Constraint Solver/i, /Publish/i, /Advanced controls/i]) {
      expect(screen.queryByRole('button', { name: label })).toBeNull();
    }
    expect(mocks.week).toHaveBeenCalledWith('teacher@school.test', 'school-current');
    expect(mocks.allocations).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('timetable load failure shows an error and never fabricates a schedule', async () => {
    mocks.week.mockRejectedValue(new Error('Published timetable could not be loaded.'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<MemoryRouter><TimetableDraftPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Published timetable could not be loaded.');
    expect(screen.queryByText('Science')).toBeNull();
    expect(screen.queryByText(/Stage 5 Blue/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDefined();
    expect(mocks.from).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('a direct bursar timetable request never mounts the management component', () => {
    mocks.role = 'bursar';
    render(<MemoryRouter><TimetableDraftPage initialView="solver" /></MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent('You do not have access');
    expect(mocks.week).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('teacher calendar is view-only even when there are no events', async () => {
    render(<SchoolCalendarPage />);
    await screen.findByText('No upcoming events');
    expect(screen.queryByRole('button', { name: /Create Event|Seed Term Events|Load Sample Events/i })).toBeNull();
    expect(mocks.seed).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('teacher sees events without edit or cancel actions', async () => {
    mocks.events.mockResolvedValue([{ id: 'event', title: 'Sports afternoon', audience: 'school',
      eventType: 'sports', startDatetime: '2026-10-20T09:00:00Z', endDatetime: '2026-10-20T11:00:00Z', allDay: false }]);
    render(<SchoolCalendarPage />);
    await screen.findByText('Sports afternoon');
    expect(screen.queryByRole('button', { name: /Edit|Delete|Cancel event|Create Event/i })).toBeNull();
  });

  it('principal retains calendar creation and timetable management', async () => {
    mocks.role = 'principal';
    render(<SchoolCalendarPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create Event' }));
    expect(screen.getByText('Event Title *')).toBeDefined();
    expect(hasPermission('principal', 'timetable.manage')).toBe(true);
    expect(hasPermission('teacher', 'timetable.manage')).toBe(false);
    expect(hasPermission('bursar', 'calendar.manage')).toBe(false);
  });

  it('leadership cannot seed invented school events from the calendar', async () => {
    mocks.role = 'principal';
    render(<SchoolCalendarPage />);
    await screen.findByText('No upcoming events');
    expect(screen.queryByRole('button', { name: /Seed|Sample/i })).toBeNull();
    expect(mocks.seed).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Create Event' })).toBeDefined();
  });

  it('calendar editing preserves the local event time on an unchanged save', async () => {
    vi.stubEnv('TZ', 'Africa/Kampala');
    mocks.role = 'principal';
    const event = { id: 'event', title: 'Morning assembly', audience: 'school', eventType: 'assembly',
      startDatetime: '2026-10-20T06:00:00.000Z', endDatetime: '2026-10-20T08:00:00.000Z', allDay: false };
    mocks.events.mockResolvedValue([event]);
    mocks.update.mockResolvedValue(event);
    render(<SchoolCalendarPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByDisplayValue('09:00')).toBeDefined();
    expect(screen.getByDisplayValue('11:00')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('event', expect.objectContaining({
      startDatetime: event.startDatetime, endDatetime: event.endDatetime,
    })));
  });

  it('new calendar events default to the local school day shortly after midnight', async () => {
    vi.stubEnv('TZ', 'Africa/Kampala');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-12T21:30:00.000Z'));
    mocks.role = 'principal';
    render(<SchoolCalendarPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create Event' }));
    expect(screen.getAllByDisplayValue('2026-10-13')).toHaveLength(2);
  });

  it('leadership timetable failed reads show an error rather than fixture pupils, teachers or assignments', async () => {
    mocks.role = 'principal';
    mocks.from.mockImplementation(() => {
      const q: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'neq', 'is', 'order', 'limit']) q[method] = () => q;
      q.then = (resolve: (value: unknown) => void) => Promise.resolve({ data: null, error: { message: 'Connection unavailable' } }).then(resolve);
      return q;
    });
    render(<MemoryRouter><TimetableDraftPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Connection unavailable/);
    expect(screen.queryByText('Stage 5 Blue')).toBeNull();
    expect(screen.queryByText('David Musoke')).toBeNull();
    expect(screen.queryByRole('button', { name: /Constraint Solver/i })).toBeNull();
  });

  it('leadership with an empty school sees no fabricated timetable and keeps setup controls', async () => {
    mocks.role = 'principal';
    render(<MemoryRouter><TimetableDraftPage /></MemoryRouter>);
    await screen.findByText('School Timetable');
    expect(screen.queryByText('Stage 5 Blue')).toBeNull();
    expect(screen.queryByText('David Musoke')).toBeNull();
    expect(screen.queryByText('Status: PUBLISHED')).toBeNull();
    expect(screen.getByRole('button', { name: 'Advanced controls' })).toBeDefined();
  });

  it('missing school never loads calendar data or a demo school', async () => {
    mocks.schoolId = null;
    render(<SchoolCalendarPage />);
    await waitFor(() => expect(screen.queryByText(/Loading school calendar/)).toBeNull());
    expect(mocks.events).not.toHaveBeenCalled();
    expect(screen.getByText(/school could not be verified/i)).toBeDefined();
  });

  it('online entries follow the school setting; no school-wide monitor or timetable builder for teachers', () => {
    const links = visibleLinks('teacher');
    expect(links.filter(link => link.href === '/teaching/online')).toHaveLength(0);
    expect(canAccessPath('teacher', '/teaching/online')).toBe(true);
    // A school that teaches online shows the teacher one online-lessons entry, but never the Online Centre.
    expect(visibleLinks('teacher', true).filter(link => link.href === '/teaching/online')).toHaveLength(1);
    expect(visibleLinks('teacher', true).some(link => link.href === '/online/centre')).toBe(false);
    expect(visibleLinks('principal', true).some(link => link.href === '/online/centre')).toBe(true);
    expect(visibleLinks('principal', false).some(link => link.href === '/online/centre')).toBe(false);
    expect(links.some(link => link.href === '/teaching/lessons')).toBe(false);
    expect(links.some(link => link.href === '/timetable')).toBe(false);
    expect(links.some(link => link.href === '/teacher/week')).toBe(true);
    expect(links.some(link => link.href === '/online/centre')).toBe(false);
    expect(canAccessPath('teacher', '/teaching/lessons')).toBe(false);
    expect(canAccessPath('principal', '/teaching/lessons')).toBe(true);
  });
});
