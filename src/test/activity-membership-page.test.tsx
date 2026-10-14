import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ActivitiesPage } from '../modules/activities/ActivitiesPage';

const state = vi.hoisted(() => ({ role: 'teacher' }));
const api = vi.hoisted(() => ({
  getActivities: vi.fn(), getActivitiesForMembers: vi.fn(), getRosterForTeacher: vi.fn(),
  getFinanceRoster: vi.fn(), setOperationalClearance: vi.fn(), getStudentDirectory: vi.fn(),
  getTerms: vi.fn(), getMemberships: vi.fn(),
}));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ schoolId: 'school-1', role: state.role }) }));
vi.mock('../modules/activities/activityService', () => ({ activityService: api }));
vi.mock('../modules/students/studentService', () => ({ studentService: { getStudentDirectory: api.getStudentDirectory } }));
vi.mock('../modules/finance/feeSetupService', () => ({ feeSetupService: { getTerms: api.getTerms } }));

const club = { id: 'club-1', name: 'Football', category: 'sports', schoolId: 'school-1', capacity: 20, enrolledCount: 1, isPaid: true, feeAmount: 50000 };
const pupil = {
  studentId: 'pupil-1', studentName: 'Amina', className: 'Year 3', activityId: 'club-1',
  activityName: 'Football', membershipStatus: 'enrolled', clearanceStatus: 'cleared',
  clearanceLabel: 'Cleared • Paid', clearanceBasis: 'paid', operationalNote: 'Private finance note',
};

beforeEach(() => {
  vi.resetAllMocks(); state.role = 'teacher';
  api.getTerms.mockResolvedValue([{ id: 'term-1', name: 'Term 1', isCurrent: true, academicYearId: 'year-1' }]);
  api.getActivities.mockResolvedValue([club]); api.getActivitiesForMembers.mockResolvedValue([club]);
  api.getRosterForTeacher.mockResolvedValue([pupil]); api.getFinanceRoster.mockResolvedValue([pupil]);
  api.getMemberships.mockResolvedValue([pupil]);
  api.getStudentDirectory.mockResolvedValue([]); api.setOperationalClearance.mockResolvedValue({});
});

describe('school clubs by responsibility', () => {
  it('shows teachers membership without financial language, actions or a whole-school pupil directory', async () => {
    render(<ActivitiesPage />);
    await screen.findByText('Amina');
    expect(screen.getByRole('columnheader', { name: 'Membership' })).toBeInTheDocument();
    expect(screen.getByText('Enrolled')).toBeInTheDocument();
    expect(screen.queryByText(/promise|clearance|paid|private finance|firewall/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new activity|enrol pupils|clearance/i })).not.toBeInTheDocument();
    expect(api.getStudentDirectory).not.toHaveBeenCalled();
    expect(api.getFinanceRoster).not.toHaveBeenCalled();
    expect(api.getActivities).not.toHaveBeenCalled();
  });

  it('parents see the same membership-only view', async () => {
    state.role = 'parent'; render(<ActivitiesPage />);
    await screen.findByText('Amina');
    expect(screen.getByText('Enrolled')).toBeInTheDocument();
    expect(screen.queryByText(/promise|clearance|paid|private finance/i)).not.toBeInTheDocument();
    expect(api.getMemberships).toHaveBeenCalledWith('school-1', { activityId: 'club-1' });
    expect(api.getRosterForTeacher).not.toHaveBeenCalled();
    expect(api.getStudentDirectory).not.toHaveBeenCalled();
  });

  it('keeps a bursar clearance basis intact when opening and saving its existing finance workflow', async () => {
    state.role = 'bursar'; render(<ActivitiesPage />);
    await screen.findByText('Amina');
    expect(api.getFinanceRoster).toHaveBeenCalledWith('club-1', 'school-1');
    fireEvent.click(screen.getByRole('button', { name: 'Clearance' }));
    expect(screen.getByDisplayValue('Paid in Full')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Clearance' }));
    await waitFor(() => expect(api.setOperationalClearance).toHaveBeenCalledWith(expect.objectContaining({ basis: 'paid', operationalNote: 'Private finance note' })));
  });

  it('clears a stale roster and reports an activity read failure', async () => {
    api.getActivitiesForMembers.mockResolvedValue([club, { ...club, id: 'club-2', name: 'Chess' }]);
    api.getActivities.mockResolvedValue([club, { ...club, id: 'club-2', name: 'Chess' }]);
    render(<ActivitiesPage />); await screen.findByText('Amina');
    api.getRosterForTeacher.mockRejectedValueOnce(new Error('Could not read memberships'));
    fireEvent.click(screen.getByRole('button', { name: /Chess/ }));
    await screen.findByText('Could not read memberships');
    expect(screen.queryByText('Amina')).not.toBeInTheDocument();
  });
});
