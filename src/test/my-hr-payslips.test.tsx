import { clearSchoolIdentityReads } from '../lib/schoolIdentityRead';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MyHRPage } from '../modules/hr/MyHRPage';
import { SchoolPayrollItem } from '../types/domain';

// Mock Supabase
const mockMaybeSingle = vi.fn();
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn((_table?: string) => ({ select: mockSelect }));

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table?: string) => mockFrom(table),
  },
}));

// Mock Auth
const mockAuthState = {
  schoolId: 'school-1' as string | null,
};

vi.mock('../lib/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-sarah' },
    role: 'teacher',
    fullName: 'Sarah Nabwire',
    schoolId: mockAuthState.schoolId,
    isLoading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    switchDevRole: vi.fn(),
  }),
}));

vi.mock('../modules/auth/identity', () => ({
  resolveMyEmployeeId: vi.fn().mockResolvedValue('emp-teacher-1'),
}));

const realisticPayslip: SchoolPayrollItem = {
  id: 'slip-aug-2026',
  schoolId: 'school-1',
  payrollRunId: 'run-aug-2026',
  employeeId: 'emp-teacher-1',
  employeeName: 'Sarah Nabwire',
  grossSalary: 1800000,
  overtimeHours: 0,
  overtimeAmount: 0,
  allowances: 0,
  otherDeductions: 0,
  paye: 180000,
  nssfEmployee: 90000,
  nssfEmployer: 180000,
  whtAmount: 0,
  advanceDeduction: 0,
  unpaidLeaveDeduction: 0,
  netPay: 1530000,
  employeeType: 'local',
  pctMonthWorked: 1,
  createdAt: '2026-08-31T00:00:00Z',
  runStatus: 'finalized',
  periodLabel: 'August 2026',
  periodMonth: '2026-08',
};

import { mapDbPayrollItem } from '../modules/payroll/payrollService';

const mockGetMyPayslips = vi.fn();

vi.mock('../modules/payroll/payrollService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../modules/payroll/payrollService')>();
  return {
    ...actual,
    payrollService: {
      ...actual.payrollService,
      getMyPayslips: (...args: any[]) => mockGetMyPayslips(...args),
      getPayrollProfile: vi.fn().mockResolvedValue(null),
    },
  };
});

vi.mock('../modules/hr/hrService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../modules/hr/hrService')>();
  return {
    hrService: {
      ...actual.hrService,
      getEffectiveBalances: vi.fn().mockResolvedValue([]),
      getMyLeaveRequests: vi.fn().mockResolvedValue([]),
      getMyAdvances: vi.fn().mockResolvedValue([]),
      getLeaveTypes: vi.fn().mockResolvedValue([]),
      getSchoolHolidays: vi.fn().mockResolvedValue([]),
    },
  };
});

describe('R1 Integration: Employee My Payslips verified identity & print gate', () => {
  beforeEach(() => {
    clearSchoolIdentityReads(); // Each test represents a fresh authenticated session.
    vi.clearAllMocks();
    mockAuthState.schoolId = 'school-1';
    mockGetMyPayslips.mockImplementation(async () => [realisticPayslip]);
  });

  it('permits printing and renders verified school name, dynamic period, and run status when verified school matches payslip', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { id: 'school-1', name: 'Kampala Junior Academy', code: 'KJA' },
      error: null,
    });

    render(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    // Dynamic pay period label in table
    await waitFor(() => {
      expect(screen.getAllByText('August 2026')[0]).toBeInTheDocument();
    });

    // Click "View Payslip"
    const viewBtn = screen.getByRole('button', { name: /view payslip/i });
    fireEvent.click(viewBtn);

    // Modal renders verified school
    await waitFor(() => {
      expect(screen.getByText('Kampala Junior Academy')).toBeInTheDocument();
    });

    // Verified run status and period label rendered
    expect(screen.getByText(/Finalized/i)).toBeInTheDocument();
    expect(screen.getByText(/Pay Period:/i)).toBeInTheDocument();

    // Print button is enabled
    const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
    expect(printBtn).not.toBeDisabled();
    expect(screen.queryByText(/Official School Identity Unverified/i)).not.toBeInTheDocument();
  });

  it('blocks printing with loading notice when school identity lookup is still in-flight', async () => {
    // Unresolved promise simulating in-flight request
    mockMaybeSingle.mockReturnValueOnce(new Promise(() => {}));

    render(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('August 2026')[0]).toBeInTheDocument();
    });

    const viewBtn = screen.getByRole('button', { name: /view payslip/i });
    fireEvent.click(viewBtn);

    await waitFor(() => {
      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).toBeDisabled();
    });

    expect(screen.getByText(/Verifying institutional school identity/i)).toBeInTheDocument();
  });

  it('blocks printing with unavailable notice when school identity lookup fails', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: null,
      error: { message: 'School not found' },
    });

    render(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('August 2026')[0]).toBeInTheDocument();
    });

    const viewBtn = screen.getByRole('button', { name: /view payslip/i });
    fireEvent.click(viewBtn);

    await waitFor(() => {
      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).toBeDisabled();
    });

    expect(screen.getByText(/Official payslips cannot be issued or printed without verified school authority/i)).toBeInTheDocument();
  });

  it('blocks printing with mismatch warning when active verified school does NOT match payslip schoolId', async () => {
    // Verified identity for school-2, but payslip belongs to school-1
    mockAuthState.schoolId = 'school-2';
    mockMaybeSingle.mockResolvedValueOnce({
      data: { id: 'school-2', name: 'Another Academy', code: 'AA' },
      error: null,
    });

    render(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('August 2026')[0]).toBeInTheDocument();
    });

    const viewBtn = screen.getByRole('button', { name: /view payslip/i });
    fireEvent.click(viewBtn);

    await waitFor(() => {
      const printBtn = screen.getByRole('button', { name: /print \/ save pdf/i });
      expect(printBtn).toBeDisabled();
    });

    expect(screen.getByText(/School context mismatch: This payslip does not match the active verified school identity/i)).toBeInTheDocument();
  });

  it('clears selected payslip modal immediately upon school context change', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'school-1', name: 'Kampala Junior Academy', code: 'KJA' },
      error: null,
    });

    const { rerender } = render(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('August 2026')[0]).toBeInTheDocument();
    });

    const viewBtn = screen.getByRole('button', { name: /view payslip/i });
    fireEvent.click(viewBtn);

    await waitFor(() => {
      expect(screen.getByText('Kampala Junior Academy')).toBeInTheDocument();
    });

    // Simulate school context change
    mockAuthState.schoolId = 'school-changed';
    rerender(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    // Modal must be closed immediately
    await waitFor(() => {
      expect(screen.queryByText(/Kampala Junior Academy/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /print \/ save pdf/i })).not.toBeInTheDocument();
    });
  });

  it('correctly maps raw snake_case database row with joined employee/person into recipient name and designation', () => {
    const rawDbRow = {
      id: 'item-888',
      school_id: 'school-1',
      payroll_run_id: 'run-aug-2026',
      employee_id: 'emp-david',
      gross_salary: 2200000,
      overtime_hours: 5,
      overtime_amount: 100000,
      allowances: 50000,
      other_deductions: 20000,
      paye: 220000,
      nssf_employee: 110000,
      nssf_employer: 220000,
      wht_amount: 0,
      advance_deduction: 0,
      unpaid_leave_deduction: 0,
      outstanding_deductions: 0,
      net_pay: 2000000,
      employee_type: 'local',
      pct_month_worked: 1,
      calculation_snapshot: { base: 2200000 },
      created_at: '2026-08-31T12:00:00Z',
      employee: {
        role: 'Head of Mathematics',
        person: {
          first_name: 'David',
          last_name: 'Mukasa',
        },
      },
      run: {
        status: 'finalized',
        school_id: 'school-1',
        period: {
          label: 'August 2026',
          period_month: '2026-08',
        },
      },
    };

    const mapped = mapDbPayrollItem(rawDbRow);

    expect(mapped.employeeName).toBe('David Mukasa');
    expect(mapped.jobTitle).toBe('Head of Mathematics');
    expect(mapped.runStatus).toBe('finalized');
    expect(mapped.periodLabel).toBe('August 2026');
    expect(mapped.periodMonth).toBe('2026-08');
    expect(mapped.grossSalary).toBe(2200000);
    expect(mapped.netPay).toBe(2000000);
  });

  it('renders real mapped employee recipient name and designation in MyHR payslip modal and enables print', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'school-1', name: 'Kampala Junior Academy', code: 'KJA' },
      error: null,
    });

    const rawDbRow = {
      id: 'item-888',
      school_id: 'school-1',
      payroll_run_id: 'run-aug-2026',
      employee_id: 'emp-david',
      gross_salary: 2200000,
      overtime_hours: 0,
      overtime_amount: 0,
      allowances: 0,
      other_deductions: 0,
      paye: 220000,
      nssf_employee: 110000,
      nssf_employer: 220000,
      wht_amount: 0,
      advance_deduction: 0,
      unpaid_leave_deduction: 0,
      outstanding_deductions: 0,
      net_pay: 1870000,
      employee_type: 'local',
      pct_month_worked: 1,
      calculation_snapshot: {},
      created_at: '2026-08-31T12:00:00Z',
      employee: {
        role: 'Head of Mathematics',
        person: {
          first_name: 'David',
          last_name: 'Mukasa',
        },
      },
      run: {
        status: 'finalized',
        school_id: 'school-1',
        period: {
          label: 'August 2026',
          period_month: '2026-08',
        },
      },
    };

    const mappedItem = mapDbPayrollItem(rawDbRow);
    mockGetMyPayslips.mockResolvedValueOnce([mappedItem]);

    render(
      <MemoryRouter>
        <MyHRPage section="payslips" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('August 2026')[0]).toBeInTheDocument();
    });

    // Open modal
    fireEvent.click(screen.getByRole('button', { name: /view payslip/i }));

    // Assert real recipient name and designation are rendered
    await waitFor(() => {
      expect(screen.getByText('David Mukasa')).toBeInTheDocument();
    });
    expect(screen.getByText('Head of Mathematics')).toBeInTheDocument();
    expect(screen.getByText('Kampala Junior Academy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /print \/ save pdf/i })).not.toBeDisabled();
  });
});
