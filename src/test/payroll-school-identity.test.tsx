import { clearSchoolIdentityReads } from '../lib/schoolIdentityRead';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';
import { PayslipDocument, VerifiedSchool } from '../modules/payroll/PayslipDocument';
import { useSchoolIdentity } from '../lib/useSchoolIdentity';
import { SchoolPayrollItem } from '../types/domain';

// Mock supabase client
const mockMaybeSingle = vi.fn();
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn((_table?: string) => ({ select: mockSelect }));

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table?: string) => mockFrom(table),
  },
}));

const mockAuthState = {
  schoolId: null as string | null,
};

vi.mock('../lib/authContext', () => ({
  useAuth: () => ({
    user: { id: 'test-user' },
    role: 'admin',
    fullName: 'Test Admin',
    schoolId: mockAuthState.schoolId,
    isLoading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    switchDevRole: vi.fn(),
  }),
}));

const sampleItem: SchoolPayrollItem = {
  id: 'item-1',
  schoolId: 'school-A',
  payrollRunId: 'run-1',
  employeeId: 'emp-1',
  employeeName: 'Sarah Nabwire',
  grossSalary: 1500000,
  overtimeHours: 0,
  overtimeAmount: 0,
  allowances: 0,
  otherDeductions: 0,
  paye: 150000,
  nssfEmployee: 75000,
  nssfEmployer: 150000,
  whtAmount: 0,
  advanceDeduction: 0,
  unpaidLeaveDeduction: 0,
  netPay: 1275000,
  employeeType: 'local',
  pctMonthWorked: 1,
  createdAt: '2026-09-01T00:00:00Z',
};

describe('R1: Payslip Letterhead & Official Printing Binding', () => {
  beforeEach(() => {
    clearSchoolIdentityReads(); // Each test represents a fresh authenticated session.
    vi.clearAllMocks();
    mockAuthState.schoolId = null;
  });

  describe('PayslipDocument fail-closed print gate', () => {
    it('authorizes print when verified school matches the payslip item', () => {
      const verifiedSchool: VerifiedSchool = {
        id: 'school-A',
        name: 'Kampala Junior Academy',
        code: 'KJA',
      };

      render(
        <PayslipDocument
          item={sampleItem}
          verifiedSchool={verifiedSchool}
          schoolIdentityStatus="verified"
          runStatus="finalized"
        />
      );

      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).not.toBeDisabled();
      expect(screen.getByText('Kampala Junior Academy')).toBeInTheDocument();
      expect(screen.queryByText(/Official School Identity Unverified/i)).not.toBeInTheDocument();
    });

    it('blocks printing when school identity is unavailable', () => {
      render(
        <PayslipDocument
          item={sampleItem}
          verifiedSchool={null}
          schoolIdentityStatus="unavailable"
          runStatus="finalized"
        />
      );

      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).toBeDisabled();
      expect(screen.getByText(/Official School Identity Unverified/i)).toBeInTheDocument();
      expect(screen.getByText('School Identity Unavailable / Unverified')).toBeInTheDocument();
    });

    it('blocks printing when school identity is still loading', () => {
      render(
        <PayslipDocument
          item={sampleItem}
          verifiedSchool={null}
          schoolIdentityStatus="loading"
          runStatus="finalized"
        />
      );

      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).toBeDisabled();
      expect(screen.getByText(/Verifying institutional school identity/i)).toBeInTheDocument();
    });

    it('blocks printing when verified school context does NOT match the payslip document (cross-school mismatch)', () => {
      // Verified school is school-B, but item belongs to school-A
      const verifiedSchool: VerifiedSchool = {
        id: 'school-B',
        name: 'Entebbe Model School',
        code: 'EMS',
      };

      render(
        <PayslipDocument
          item={sampleItem}
          verifiedSchool={verifiedSchool}
          schoolIdentityStatus="verified"
          runStatus="finalized"
        />
      );

      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).toBeDisabled();
      expect(screen.getByText(/School context mismatch/i)).toBeInTheDocument();
      // Must not render School B as the authorizing header for School A's payslip!
      expect(screen.queryByText('Entebbe Model School')).not.toBeInTheDocument();
      expect(screen.getByText('School Identity Unavailable / Unverified')).toBeInTheDocument();
    });
  });

  describe('useSchoolIdentity query sequence tracking & error handling', () => {
    it('handles query error honestly and enters unavailable state', async () => {
      mockMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'Database connection failure: RLS restriction' },
      });

      const { result } = renderHook(() => useSchoolIdentity('school-failed'));

      await waitFor(() => {
        expect(result.current.status).toBe('unavailable');
      });

      expect(result.current.name).toBeNull();
      expect(result.current.error).toBe('Database connection failure: RLS restriction');
    });

    it('handles missing school context as unavailable immediately', () => {
      const { result } = renderHook(() => useSchoolIdentity(null));
      expect(result.current.status).toBe('unavailable');
      expect(result.current.name).toBeNull();
      expect(result.current.error).toBe('No school identity available');
    });

    it('clears school A immediately on context change to B, and if B fails, A does not authorize B', async () => {
      // Step 1: School A resolves successfully
      mockMaybeSingle.mockResolvedValueOnce({
        data: { id: 'school-A', name: 'School Alpha', code: 'SA' },
        error: null,
      });

      let currentTarget = 'school-A';
      const { result, rerender } = renderHook(() => useSchoolIdentity(currentTarget));

      await waitFor(() => {
        expect(result.current.status).toBe('verified');
      });
      expect(result.current.name).toBe('School Alpha');

      // Step 2: Switch to School B, where B's read will be rejected
      mockMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'School B not found' },
      });

      currentTarget = 'school-B';
      rerender();

      // Immediately upon changing, prior identity must be cleared
      expect(result.current.name).toBeNull();

      await waitFor(() => {
        expect(result.current.status).toBe('unavailable');
      });
      expect(result.current.name).toBeNull();
      expect(result.current.error).toBe('School B not found');
    });

    it('discards stale out-of-order query responses (stale A resolving after B)', async () => {
      let resolveA: (val: any) => void;
      const slowPromiseA = new Promise((resolve) => {
        resolveA = resolve;
      });

      let resolveB: (val: any) => void;
      const fastPromiseB = new Promise((resolve) => {
        resolveB = resolve;
      });

      // First query for A returns slow promise
      mockMaybeSingle.mockReturnValueOnce(slowPromiseA);
      // Second query for B returns fast promise
      mockMaybeSingle.mockReturnValueOnce(fastPromiseB);

      let currentTarget = 'school-A';
      const { result, rerender } = renderHook(() => useSchoolIdentity(currentTarget));

      // School A started loading
      expect(result.current.status).toBe('loading');

      // User/context switches to School B before A completes
      currentTarget = 'school-B';
      rerender();

      // Now resolve School B
      act(() => {
        resolveB!({
          data: { id: 'school-B', name: 'School Beta', code: 'SB' },
          error: null,
        });
      });

      await waitFor(() => {
        expect(result.current.status).toBe('verified');
      });
      expect(result.current.schoolId).toBe('school-B');
      expect(result.current.name).toBe('School Beta');

      // Now the delayed response for School A finally arrives
      act(() => {
        resolveA!({
          data: { id: 'school-A', name: 'School Alpha', code: 'SA' },
          error: null,
        });
      });

      // Stale response must be discarded: result MUST remain School Beta!
      expect(result.current.schoolId).toBe('school-B');
      expect(result.current.name).toBe('School Beta');
      expect(result.current.status).toBe('verified');
    });
  });
});
