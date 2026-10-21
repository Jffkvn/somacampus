/**
 * Timetable wizard render tests: guided setup loads foundation status, and the
 * "who teaches what" step reads the class pages' list and only sets lessons a week.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}));

vi.mock('../lib/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    session: null,
    role: 'principal',
    fullName: 'Dr. Edward Ssenyonga',
    schoolId: '22222222-2222-2222-2222-222222222222',
    isLoading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    switchDevRole: vi.fn(),
  }),
  AuthProvider: ({ children }: any) => children,
}));

import { supabase } from '../lib/supabase';
import { timetablePolicyService } from '../modules/planning/timetablePolicyService';
import { TimetableWizard } from '../modules/planning/TimetableWizard';

const SCHOOL = '22222222-2222-2222-2222-222222222222';
const CLS = '55555555-5555-5555-5555-555555555551';
const MATH = '77777777-7777-7777-7777-777777777771';
const T1 = '99999999-9999-9999-9999-999999999992';

function mockTables() {
  (supabase.from as any).mockImplementation((table: string) => {
    const data: Record<string, any[]> = {
      academic_years: [{ id: 'y1', name: '2026-2027' }],
      terms: [{ id: 't1', name: 'Term 1' }],
      classes: [{ id: CLS, name: 'Stage 6' }],
      subjects: [{ id: MATH, name: 'Mathematics' }],
      employees: [{ id: T1, people: { first_name: 'David', last_name: 'Anthony', auth_user_id: 'user-1' } }],
    };
    const rows = data[table] ?? [];
    const chain: any = {};
    chain.select = () => chain;
    chain.eq = () => chain;
    chain.is = () => chain;
    chain.order = () => chain;
    chain.limit = () => chain;
    chain.then = (resolve: any) => Promise.resolve({ data: rows, error: null }).then(resolve);
    return chain;
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mockTables();
  vi.spyOn(timetablePolicyService, 'getOfficialTeachingSubjects').mockResolvedValue([
    { teacherId: T1, subjectId: MATH } as any,
  ]);
  vi.spyOn(timetablePolicyService, 'getTeachingAllocations').mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TimetableWizard guided setup', () => {
  it('shows foundation status with year, terms, classes, subjects', async () => {
    render(
      <MemoryRouter>
        <TimetableWizard schoolId={SCHOOL} />
      </MemoryRouter>
    );
    await screen.findByText(/School setup for timetabling/i);
    expect(screen.getByText(/2026-2027/)).toBeDefined();
    expect(screen.getByText(/Term 1/)).toBeDefined();
  });

  it('who teaches what comes from the class pages; with none yet it points there', async () => {
    render(
      <MemoryRouter>
        <TimetableWizard schoolId={SCHOOL} />
      </MemoryRouter>
    );
    await screen.findByText(/School setup for timetabling/i);
    fireEvent.click(screen.getByText(/Continue to staffing/i));
    await screen.findByText(/Who teaches what/i);
    expect(screen.getByRole('link', { name: 'Open Classes' })).toHaveAttribute('href', '/classes');
    expect(screen.queryByText(/Auto-fill/i)).toBeNull();
  });

  it('shows each stream and subject with its teacher, and only saves lessons a week', async () => {
    vi.spyOn(timetablePolicyService, 'getTeachingAllocations').mockResolvedValue([
      {
        id: 'a1', schoolId: SCHOOL, academicYearId: 'y1', classId: CLS, className: 'Stage 6', streamId: 's1', streamName: 'Blue',
        subjectId: MATH, subjectName: 'Mathematics', teacherId: T1, periodsPerWeek: 4, status: 'approved',
        allocationSource: 'human', effectiveFrom: '2026-01-01', effectiveTo: null,
      } as any,
    ]);
    const periodsSpy = vi.spyOn(timetablePolicyService, 'setAllocationPeriods').mockResolvedValue(undefined);
    const saveSpy = vi.spyOn(timetablePolicyService, 'saveTeachingAllocation');
    render(
      <MemoryRouter>
        <TimetableWizard schoolId={SCHOOL} />
      </MemoryRouter>
    );
    await screen.findByText(/School setup for timetabling/i);
    fireEvent.click(screen.getByText(/Continue to staffing/i));
    await screen.findByText('Stage 6 Blue — Mathematics');
    expect(screen.getByRole('link', { name: 'David Anthony' })).toHaveAttribute('href', `/staff/${T1}`);
    fireEvent.change(screen.getByLabelText('Lessons a week for Stage 6 Blue Mathematics'), { target: { value: '6' } });
    fireEvent.click(screen.getByText(/Save and continue/i));
    await vi.waitFor(() => expect(periodsSpy).toHaveBeenCalledWith('a1', 6));
    expect(saveSpy).not.toHaveBeenCalled();
  });
});
