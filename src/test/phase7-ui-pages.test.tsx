import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FeesPage } from '../modules/fees/FeesPage';
import { PayrollDashboardPage } from '../modules/payroll/PayrollDashboardPage';
import { MyHRPage } from '../modules/hr/MyHRPage';
import { activityService } from '../modules/activities/activityService';
import { INITIAL_ACTIVITIES, INITIAL_ACTIVITY_ENROLMENTS } from '../modules/activities/fixtures/activityFixtures';
import { ActivitiesPage } from '../modules/activities/ActivitiesPage';
import { ExpensesPage } from '../modules/expenses/ExpensesPage';
import { SchoolDashboardPage } from '../modules/leadership/SchoolDashboardPage';

// Mock auth identity: MyHRPage resolves the viewer via useAuth +
// resolveMyEmployeeId. Headless tests run the mock-env DEMO path with the
// pinned demo teacher (no provider needed).
vi.mock('../lib/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    session: null,
    role: 'teacher',
    fullName: 'Sarah Nabwire',
    schoolId: 'school-default',
    isLoading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    switchDevRole: vi.fn(),
  }),
  AuthProvider: ({ children }: any) => children,
}));

// Mock recharts ResponsiveContainer to avoid jsdom zero-dimension warnings
vi.mock('recharts', async () => {
  const original = await vi.importActual<any>('recharts');
  return {
    ...original,
    ResponsiveContainer: ({ children }: any) => <div style={{ width: 500, height: 300 }}>{children}</div>,
  };
});

// The cockpit's money card reads report_money through this service; mock it for the headless test.
vi.mock('../modules/finance/moneyMovementService', () => ({
  moneyMovementService: {
    getInstitutionalMoneyPicture: vi.fn().mockResolvedValue({
      termName: 'Term 1',
      moneyIn: { totalCollected: 3_600_000 },
      moneyOut: { staffPayroll: 10_670_000, schoolOperations: 380_000, totalExpenditure: 11_050_000 },
      netOperationalMovement: -7_450_000,
      totalAssessedCharges: 25_550_000,
      outstandingStudentCharges: 21_950_000,
      collectionRatePercentage: 14.1,
    }),
  },
}));

// Mock leadershipService so it doesn't query remote Supabase during headless test
vi.mock('../modules/leadership/leadershipService', () => ({
  leadershipService: {
    getSchoolLeadershipDashboard: vi.fn().mockResolvedValue({
      schoolName: "Grace's Cambridge Centre",
      academicTerm: 'Term 1, 2026-2027',
      stats: {
        enrolledStudents: 342,
        activeTeachers: 28,
        attendanceRate: 94.2,
        lessonsCompleted: 18,
        lessonsExpected: 24,
      },
      attendanceTrend: [
        { day: 'Mon', studentRate: 92, staffRate: 96 },
        { day: 'Tue', studentRate: 95, staffRate: 98 },
      ],
      activeLessons: [],
      alerts: [],
    }),
  },
}));

describe('Phase 7 UI Pages & Components Suite', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://mock.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.mock');
    vi.spyOn(activityService, 'getActivitiesForMembers').mockResolvedValue(INITIAL_ACTIVITIES.map((activity) => ({
      id: activity.id, schoolId: activity.schoolId, academicYearId: activity.academicYearId,
      termId: activity.termId, name: activity.name, category: activity.category,
      status: activity.status, capacity: activity.capacity ?? null, enrolledCount: activity.enrolledCount ?? 0,
    })));
    vi.spyOn(activityService, 'getRosterForTeacher').mockResolvedValue(INITIAL_ACTIVITY_ENROLMENTS.map((p) => ({
      studentId: p.studentId, studentName: p.studentName!, className: p.className!, streamName: p.streamName ?? null,
      activityId: p.activityId, activityName: 'Competitive Swimming Squad', membershipStatus: p.status,
    })));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(activityService.getActivitiesForMembers).mockRestore();
    vi.mocked(activityService.getRosterForTeacher).mockRestore();
  });

  describe('FeesPage (School Finance & Student Accounts)', () => {
    it('renders KPI stat cards and student fee accounts ledger', async () => {
      render(
        <MemoryRouter>
          <FeesPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: /School fees/i })).toBeInTheDocument();
      });

      expect(screen.getByText('Fees received')).toBeInTheDocument();
      expect(screen.getByText('Matched to fees')).toBeInTheDocument();
      expect(screen.getByText('Paid in advance')).toBeInTheDocument();
      expect(screen.getByText('Total fees charged')).toBeInTheDocument();
      expect(screen.getByText('Still owed')).toBeInTheDocument();
      expect(screen.getByText('Each pupil')).toBeInTheDocument();

      // Verify Rapid Intake Modal opens
      const recordBtn = screen.getByRole('button', { name: /record payment/i });
      fireEvent.click(recordBtn);
      expect(screen.getByText('Record Fee Payment')).toBeInTheDocument();
      expect(screen.getByText(/Automated Allocation:/i)).toBeInTheDocument();
    });
  });

  describe('PayrollDashboardPage (Native Uganda Payroll Engine)', () => {
    it('renders period selector, 5-state lifecycle stepper, export buttons, and payroll lines', async () => {
      render(
        <MemoryRouter>
          <PayrollDashboardPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Staff pay')).toBeInTheDocument();
      });

      // Period selector
      expect(screen.getAllByText(/September 2026/i).length).toBeGreaterThan(0);

      // Statutory exports
      expect(screen.getByRole('button', { name: /ura paye/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /nssf schedule/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /bank eft/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /mtn momo/i })).toBeInTheDocument();

      // Payroll lines table
      expect(screen.getByText('Employee')).toBeInTheDocument();
      expect(screen.getByText('Tax type')).toBeInTheDocument();
      expect(screen.getByText('Gross Salary')).toBeInTheDocument();
      expect(screen.getByText('Net Pay')).toBeInTheDocument();

      // Verify staff lines exist
      expect(screen.getByText('David Kato')).toBeInTheDocument();
      expect(screen.getByText('Sarah Nabwire')).toBeInTheDocument();
    });
  });

  describe('MyHRPage (Staff Submenu Views: Leave, Advances, Payslips)', () => {
    it('renders leave management with effective balances and apply for leave modal', async () => {
      render(
        <MemoryRouter>
          <MyHRPage section="leave" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: /Leave & balances/i })).toBeInTheDocument();
      });

      // Honest mock env: no seeded leave-type fakes, so no balance cards
      // render (hrService reads resolve to []). The shell and modal still work.
      expect(screen.queryAllByText('Annual Leave').length).toBe(0);
      expect(screen.queryAllByText('Sick Leave').length).toBe(0);

      // Apply for Leave modal
      const applyLeaveBtn = screen.getByRole('button', { name: /apply for leave/i });
      fireEvent.click(applyLeaveBtn);
      expect(screen.getByRole('heading', { level: 3, name: 'Apply for Leave' })).toBeInTheDocument();
      expect(screen.getByText('Day Portion')).toBeInTheDocument();
    });

    it('renders salary advances submenu view without tabs', async () => {
      render(
        <MemoryRouter>
          <MyHRPage section="advances" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: /Salary advances/i })).toBeInTheDocument();
      });

      expect(screen.getByText('Salary Advance Policy Guidelines')).toBeInTheDocument();
      expect(screen.getByText('Salary Advance History & Repayments')).toBeInTheDocument();
    });

    it('renders my payslips submenu view with verified records', async () => {
      render(
        <MemoryRouter>
          <MyHRPage section="payslips" />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: /My payslips/i })).toBeInTheDocument();
      });

      expect(screen.getByText('My Official Salary Payslips')).toBeInTheDocument();
      expect(screen.getByText('Net Take-Home')).toBeInTheDocument();
    });
  });

  describe('ActivitiesPage (class membership)', () => {
    it('renders class memberships without office approval details', async () => {
      render(
        <MemoryRouter>
          <ActivitiesPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('My Class Activities')).toBeInTheDocument();
      });

      expect(screen.queryByText(/Financial Privacy Firewall/i)).not.toBeInTheDocument();

      // Activities list (using getAllByText since name appears in selector card and active header)
      expect(screen.getAllByText('Competitive Swimming Squad').length).toBeGreaterThan(0);
      expect(screen.getByText('Junior Robotics & STEM Club')).toBeInTheDocument();

      expect(screen.getByText('Membership')).toBeInTheDocument();
      expect(screen.queryByText('Clearance Basis')).not.toBeInTheDocument();

      // Verify ZERO fee balances or currency symbols in the participant table
      const participantRosterTable = screen.getByRole('table');
      expect(participantRosterTable.textContent).not.toContain('UGX');
      expect(participantRosterTable.textContent).not.toContain('arrears');
      expect(participantRosterTable.textContent).not.toContain('balance');
    });
  });

  describe('ExpensesPage (School Operating Expenses)', () => {
    it('renders operating expenditure KPI cards, category filters, and record expense modal', async () => {
      render(
        <MemoryRouter>
          <ExpensesPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Running costs')).toBeInTheDocument();
      });

      expect(screen.getByText('Spent this term')).toBeInTheDocument();
      expect(screen.getByText('Not yet approved')).toBeInTheDocument();
      expect(screen.getByText('All payments')).toBeInTheDocument();

      // Record a payment
      const recordBtn = screen.getByRole('button', { name: /record a payment/i });
      fireEvent.click(recordBtn);
      expect(screen.getAllByText('Record a payment').length).toBeGreaterThan(1);
    });
  });

  describe('SchoolDashboardPage (Institutional Cash Movement Integration)', () => {
    it('renders Institutional Cash Movement card with Money In vs Money Out in leadership dashboard', async () => {
      render(
        <MemoryRouter>
          <SchoolDashboardPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('School overview')).toBeInTheDocument();
      });

      // Cash Flow card (P2 hierarchy: one title, in/out as number heroes)
      expect(screen.getByText(/Money this term/i)).toBeInTheDocument();
      expect(screen.getByText('Left over this term')).toBeInTheDocument();
      expect(screen.getByText('Money in')).toBeInTheDocument();
      expect(screen.getByText('Money out')).toBeInTheDocument();
      expect(screen.getByText("Staff pay (with the school's NSSF)")).toBeInTheDocument();
      expect(screen.getByText('Running costs (food, bills, repairs)')).toBeInTheDocument();
      expect(screen.getByText('14.1% of fees collected')).toBeInTheDocument();
    });
  });
});
