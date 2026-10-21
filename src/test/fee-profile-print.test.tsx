import { clearSchoolIdentityReads } from '../lib/schoolIdentityRead';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { FeeProfilePage } from '../modules/fees/FeeProfilePage';
import { StudentFeeStatement } from '../types/domain';
import { financeService } from '../modules/finance/financeService';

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
    user: { id: 'bursar-1' },
    role: 'finance_officer',
    fullName: 'David Kato',
    schoolId: mockAuthState.schoolId,
    isLoading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    switchDevRole: vi.fn(),
  }),
}));

const sampleStatement: StudentFeeStatement = {
  studentId: 'student-123',
  studentName: 'Amari Kyomugisha',
  admissionNumber: 'SCH-2026-0042',
  className: 'Primary 4 Blue',
  totalAssessed: 1200000,
  totalPaid: 1200000,
  balance: 0,
  clearanceStatus: 'cleared',
  charges: [],
  payments: [],
};

vi.mock('../modules/finance/financeService', () => ({
  financeService: {
    getStudentFeeStatement: vi.fn().mockImplementation(async () => sampleStatement),
    getStudentClubEnrolments: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../modules/students/studentService', () => ({
  studentService: {
    getStudentDirectory: vi.fn().mockResolvedValue([
      { studentId: 'student-123', className: 'Primary 4 Blue' },
    ]),
  },
}));

describe('R2/R5 Integration: FeeProfilePage verified school identity and print gate', () => {
  const originalPrint = window.print;

  beforeEach(() => {
    clearSchoolIdentityReads(); // Each test represents a fresh authenticated session.
    vi.clearAllMocks();
    window.print = vi.fn();
    mockAuthState.schoolId = 'school-1';
  });

  afterEach(() => {
    window.print = originalPrint;
  });

  const renderComponent = () =>
    render(
      <MemoryRouter initialEntries={['/fees/student-123']}>
        <Routes>
          <Route path="/fees/:studentId" element={<FeeProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

  it('blocks printing when school identity lookup is loading and displays loading explanation', async () => {
    // School lookup in-flight
    mockMaybeSingle.mockReturnValueOnce(new Promise(() => {}));

    renderComponent();

    await waitFor(() => {
      expect(screen.getAllByText('Amari Kyomugisha')[0]).toBeInTheDocument();
    });

    const printBtn = screen.getByRole('button', { name: /print statement/i });
    expect(printBtn).toBeDisabled();

    // Clicking disabled button or invoking handler does not call window.print
    fireEvent.click(printBtn);
    expect(window.print).not.toHaveBeenCalled();

    // Explanatory loading notice
    expect(screen.getByText(/Verifying school identity… Official statement printing is disabled while loading/i)).toBeInTheDocument();
  });

  it('blocks printing when school identity lookup fails and renders unverified fallback header', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: null,
      error: { message: 'School not found' },
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getAllByText('Amari Kyomugisha')[0]).toBeInTheDocument();
    });

    const printBtn = screen.getByRole('button', { name: /print statement/i });
    expect(printBtn).toBeDisabled();

    fireEvent.click(printBtn);
    expect(window.print).not.toHaveBeenCalled();

    // Explanatory unavailable notice
    expect(screen.getByText(/Official school statements cannot be issued without verified school authority/i)).toBeInTheDocument();

    // Print letterhead plainly marked unverified
    expect(screen.getByText('School Identity Unavailable / Unverified')).toBeInTheDocument();
    expect(screen.getByText(/Unverified Statement — Official School Authority Not Verified/i)).toBeInTheDocument();
  });

  it('permits printing when school identity is verified and matches statement context', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { id: 'school-1', name: 'Greenwood Academy International', code: 'GAI' },
      error: null,
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getAllByText('Amari Kyomugisha')[0]).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('Greenwood Academy International')).toBeInTheDocument();
    });

    const printBtn = screen.getByRole('button', { name: /print statement/i });
    expect(printBtn).not.toBeDisabled();

    // Click print
    fireEvent.click(printBtn);
    expect(window.print).toHaveBeenCalledTimes(1);

    // Unverified warning must NOT be shown
    expect(screen.queryByText(/Unverified Statement/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Verifying school identity/i)).not.toBeInTheDocument();
  });

  it('clears previous statement on school context change and does not authorize mismatched school', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'school-1', name: 'Greenwood Academy International', code: 'GAI' },
      error: null,
    });

    const { rerender } = renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Greenwood Academy International')).toBeInTheDocument();
    });

    // Change to school-2 where student fee statement read fails or lookup changes
    mockAuthState.schoolId = 'school-2';
    mockMaybeSingle.mockResolvedValueOnce({
      data: { id: 'school-2', name: 'Other School', code: 'OTH' },
      error: null,
    });

    rerender(
      <MemoryRouter initialEntries={['/fees/student-123']}>
        <Routes>
          <Route path="/fees/:studentId" element={<FeeProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    // Immediately shows loading and re-evaluates statement
    await waitFor(() => {
      expect(screen.queryByText('Greenwood Academy International')).not.toBeInTheDocument();
    });
  });

  it('drops deferred responses from pupil A when navigating to pupil B within same school', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'school-1', name: 'Greenwood Academy International', code: 'GAI' },
      error: null,
    });

    let resolvePupilA!: (stmt: StudentFeeStatement) => void;
    const pendingPupilA = new Promise<StudentFeeStatement>((resolve) => {
      resolvePupilA = resolve;
    });

    const pupilBStatement: StudentFeeStatement = {
      ...sampleStatement,
      studentId: 'student-B',
      studentName: 'Pupil B',
      admissionNumber: 'SCH-2026-0099',
    };

    vi.mocked(financeService.getStudentFeeStatement)
      .mockReturnValueOnce(pendingPupilA)
      .mockResolvedValueOnce(pupilBStatement);

    function Navigation() {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/fees/student-B')}>Go to Pupil B</button>;
    }

    render(
      <MemoryRouter initialEntries={['/fees/student-A']}>
        <Navigation />
        <Routes>
          <Route path="/fees/:studentId" element={<FeeProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    // Initial load for student-A is called
    await waitFor(() => {
      expect(financeService.getStudentFeeStatement).toHaveBeenCalledWith('student-A');
    });

    // Navigate to student-B
    fireEvent.click(screen.getByRole('button', { name: 'Go to Pupil B' }));

    // Pupil B loads and renders
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pupil B' })).toBeInTheDocument();
    });

    const printBtn = screen.getByRole('button', { name: /print statement/i });
    expect(printBtn).not.toBeDisabled();

    // Now resolve late Pupil A
    await act(async () => {
      resolvePupilA({
        ...sampleStatement,
        studentId: 'student-A',
        studentName: 'Pupil A',
      });
    });

    // Pupil A response must be dropped; Pupil B must remain displayed
    expect(screen.queryByRole('heading', { name: 'Pupil A' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pupil B' })).toBeInTheDocument();
    expect(printBtn).not.toBeDisabled();
  });

  it('ignores deferred failure from pupil A and preserves loaded pupil B state', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'school-1', name: 'Greenwood Academy International', code: 'GAI' },
      error: null,
    });

    let rejectPupilA!: (err: Error) => void;
    const pendingPupilA = new Promise<StudentFeeStatement>((_, reject) => {
      rejectPupilA = reject;
    });

    const pupilBStatement: StudentFeeStatement = {
      ...sampleStatement,
      studentId: 'student-B',
      studentName: 'Pupil B',
      admissionNumber: 'SCH-2026-0099',
    };

    vi.mocked(financeService.getStudentFeeStatement)
      .mockReturnValueOnce(pendingPupilA)
      .mockResolvedValueOnce(pupilBStatement);

    function Navigation() {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/fees/student-B')}>Go to Pupil B</button>;
    }

    render(
      <MemoryRouter initialEntries={['/fees/student-A']}>
        <Navigation />
        <Routes>
          <Route path="/fees/:studentId" element={<FeeProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(financeService.getStudentFeeStatement).toHaveBeenCalledWith('student-A');
    });

    // Navigate to student-B
    fireEvent.click(screen.getByRole('button', { name: 'Go to Pupil B' }));

    // Pupil B loads
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pupil B' })).toBeInTheDocument();
    });

    // Reject Pupil A with network/db error
    await act(async () => {
      rejectPupilA(new Error('Network error loading pupil A'));
    });

    // Pupil A error must not overwrite loaded Pupil B
    expect(screen.queryByText(/Network error loading pupil A/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pupil B' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /print statement/i })).not.toBeDisabled();
  });
});
