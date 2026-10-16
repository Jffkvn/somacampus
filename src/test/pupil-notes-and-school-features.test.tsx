import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  createObservation: vi.fn(),
  employeeId: 'emp-1' as string | null,
  enrolment: { data: { class_id: 'class-1', stream_id: null, classes: { name: 'Year 2 Test' } }, error: null } as { data: unknown; error: unknown },
  features: { teachesOnline: false, homeworkUploads: false },
}));

function query(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'order', 'limit']) chain[name] = () => chain;
  chain.maybeSingle = () => Promise.resolve(result);
  chain.then = (resolveFn: (v: unknown) => unknown) => Promise.resolve(result).then(resolveFn);
  return chain;
}

vi.mock('../lib/supabase', () => ({ supabase: {
  rpc: mocks.rpc,
  from: (table: string) => table === 'student_enrolments'
    ? query(mocks.enrolment)
    : query({ data: [{ id: 'sub-maths', name: 'Mathematics' }], error: null }),
} }));
vi.mock('../modules/auth/identity', () => ({ resolveMyEmployeeId: () => Promise.resolve(mocks.employeeId) }));
vi.mock('../modules/teaching/observationService', () => ({ observationService: { createObservation: mocks.createObservation } }));
vi.mock('../lib/useSchoolIdentity', () => ({
  useSchoolIdentity: () => ({ status: 'verified', schoolId: 'school-1', name: 'Pilot School', features: mocks.features }),
}));

import { PupilNoteModal } from '../modules/students/PupilNoteModal';
import { SchoolFeaturesCard } from '../modules/admin/SchoolFeaturesCard';

const migration = (name: string) => readFileSync(resolve(__dirname, '../../supabase/migrations', name), 'utf8');

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.createObservation.mockReset();
  mocks.employeeId = 'emp-1';
  mocks.enrolment = { data: { class_id: 'class-1', stream_id: null, classes: { name: 'Year 2 Test' } }, error: null };
});

describe('quick pupil note', () => {
  const open = () => render(<PupilNoteModal isOpen onClose={vi.fn()} onSaved={vi.fn()} schoolId="school-1" studentId="pupil-1" studentName="Amani" />);

  it('saves a subject note against the pupil\'s current class, staff-only by default', async () => {
    mocks.createObservation.mockResolvedValue({});
    open();
    expect(await screen.findByText('Class: Year 2 Test')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'sub-maths' } });
    fireEvent.change(screen.getByLabelText('Kind of note'), { target: { value: 'strength' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: '  Counts on in tens  ' } });
    fireEvent.click(screen.getByText('Save note'));
    await waitFor(() => expect(mocks.createObservation).toHaveBeenCalledTimes(1));
    expect(mocks.createObservation).toHaveBeenCalledWith(expect.objectContaining({
      schoolId: 'school-1', studentId: 'pupil-1', teacherId: 'emp-1', classId: 'class-1',
      subjectId: 'sub-maths', observationType: 'strength', observationText: 'Counts on in tens', visibility: 'academic_team',
    }));
  });

  it('shares with parents only when ticked', async () => {
    mocks.createObservation.mockResolvedValue({});
    open();
    await screen.findByText('Class: Year 2 Test');
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Great reading' } });
    fireEvent.click(screen.getByLabelText('Share with parents'));
    fireEvent.click(screen.getByText('Save note'));
    await waitFor(() => expect(mocks.createObservation).toHaveBeenCalledWith(expect.objectContaining({ subjectId: null, visibility: 'parent_visible' })));
  });

  it('says plainly when the pupil has no class instead of offering a form that cannot save', async () => {
    mocks.enrolment = { data: null, error: null };
    open();
    expect((await screen.findByRole('alert')).textContent).toMatch(/no current class/);
  });

  it('shows the server refusal instead of pretending the note was saved', async () => {
    mocks.createObservation.mockRejectedValue(new Error('new row violates row-level security policy'));
    open();
    await screen.findByText('Class: Year 2 Test');
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'x' } });
    fireEvent.click(screen.getByText('Save note'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/row-level security/);
  });
});

describe('school features card', () => {
  it('starts with both switches off and saves a change through the server', async () => {
    mocks.rpc.mockResolvedValue({ data: { homeworkUploads: true }, error: null });
    render(<SchoolFeaturesCard />);
    const uploads = screen.getByLabelText('Pupils and parents can upload homework photos') as HTMLInputElement;
    expect(uploads.checked).toBe(false);
    expect((screen.getByLabelText('This school teaches online') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(uploads);
    await waitFor(() => expect(uploads.checked).toBe(true));
    expect(mocks.rpc).toHaveBeenCalledWith('set_school_feature', { p_school_id: 'school-1', p_feature: 'homeworkUploads', p_enabled: true });
  });

  it('keeps the switch where it was when the server refuses', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Only the principal or admin can change school settings' } });
    render(<SchoolFeaturesCard />);
    const online = screen.getByLabelText('This school teaches online') as HTMLInputElement;
    fireEvent.click(online);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Only the principal or admin/);
    expect(online.checked).toBe(false);
  });
});

describe('server-side rules for the pilot switches and notes', () => {
  it('refuses homework hand-in in the database while uploads are off, not just in the app', () => {
    const sql = migration('20261014000003_school_feature_settings.sql');
    expect(sql).toMatch(/BEFORE INSERT ON public\.learning_submissions/);
    expect(sql).toMatch(/school_feature_enabled\(NEW\.school_id, 'homeworkUploads'\)/);
    expect(sql).toMatch(/is_school_academic_manager\(p_school_id\)/);
  });

  it('scopes pupil notes to the signed-in teacher\'s own school and keeps notes from deletion', () => {
    const sql = migration('20261014000004_teacher_observation_school_scope.sql');
    expect(sql).toMatch(/p\.auth_user_id = auth\.uid\(\) AND e\.id = p_teacher_id AND e\.school_id = p_school_id/);
    expect(sql).toMatch(/REVOKE DELETE, TRUNCATE ON public\.teacher_observations FROM authenticated/);
  });
});
