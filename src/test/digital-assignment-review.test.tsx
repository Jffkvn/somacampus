import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  detail: vi.fn(), identity: vi.fn(), uploads: vi.fn(), signedUrl: vi.fn(), review: vi.fn(),
  rubricList: vi.fn(), result: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ schoolId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', role: 'teacher', user: { id: 'actor' } }) }));
vi.mock('../modules/auth/identity', () => ({ resolveMyEmployeeId: mocks.identity }));
vi.mock('../modules/teaching/assignmentService', () => ({ assignmentService: { getAssignmentDetail: mocks.detail } }));
vi.mock('../modules/learning/submissionService', () => ({ submissionService: {
  listForAssignment: mocks.uploads, getAttachmentUrl: mocks.signedUrl, recordHumanReview: mocks.review,
} }));
vi.mock('../modules/learning/gradebookService', () => ({ gradebookService: { listRubrics: mocks.rubricList, recordResult: mocks.result } }));

import { AssignmentReviewPage } from '../modules/teaching/AssignmentReviewPage';

const school = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const assignmentId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const pupil = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const latestId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const assignment = { id: assignmentId, schoolId: school, title: 'Parts of a plant', evidenceTrack: 'formal_graded',
  maxScore: 20, status: 'published', dueDate: '2026-10-12', assignedDate: '2026-10-10', subjectName: 'Science',
  submissionType: 'homework', instructions: 'Draw and label a plant.', expectedCount: 1, submittedCount: 1, missingCount: 0, reviewedCount: 0, excusedCount: 0 };
const roster = [{ id: 'paper-row', studentId: pupil, studentName: 'Amari Example', assignmentId,
  participationStatus: 'expected', submissionStatus: 'pending', teacherReviewStatus: 'unreviewed', workType: 'notebook' }];
const upload = { id: latestId, schoolId: school, assignmentId, studentId: pupil, attempt: 2, state: 'resubmitted',
  submittedAt: '2026-10-12T09:00:00Z', textBody: 'My corrected plant diagram.', late: false,
  attachments: [{ id: 'photo', kind: 'photo', storagePath: `${school}/${pupil}/${assignmentId}/new.jpg`, mime: 'image/jpeg', sortOrder: 0 }] };

function mount() {
  return render(<MemoryRouter initialEntries={[`/teaching/assignments/${assignmentId}`]}>
    <Routes><Route path="/teaching/assignments/:assignmentId" element={<AssignmentReviewPage />} /></Routes>
  </MemoryRouter>);
}
async function openUpload() {
  fireEvent.click(await screen.findByRole('button', { name: 'Open uploaded work for Amari Example' }));
  const photo = await screen.findByRole('img', { name: 'Amari Example — uploaded photo 1' });
  fireEvent.load(photo);
  return photo;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.detail.mockResolvedValue({ assignment, submissions: roster });
  mocks.identity.mockResolvedValue('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee');
  mocks.rubricList.mockResolvedValue([]);
  mocks.uploads.mockResolvedValue([{ ...upload, id: 'old-upload', state: 'submitted', attempt: 1, textBody: 'Old diagram.' }, upload]);
  mocks.signedUrl.mockResolvedValue('https://files.example.test/new.jpg');
  mocks.review.mockResolvedValue({ resultId: 'ffffffff-ffff-ffff-ffff-ffffffffffff' });
});

describe('uploaded work on the existing assignment review page', () => {
  it('opens the latest attempt and saves one human review against its exact pupil and submission', async () => {
    mount();
    const photo = await openUpload();
    expect(photo).toHaveAttribute('src', 'https://files.example.test/new.jpg');
    expect(screen.getByText('My corrected plant diagram.')).toBeDefined();
    expect(screen.queryByText('Old diagram.')).toBeNull();
    fireEvent.change(screen.getByLabelText('Score for uploaded work'), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Feedback for uploaded work'), { target: { value: 'Good labels. Check the roots.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save uploaded work review' }));
    await waitFor(() => expect(mocks.review).toHaveBeenCalledTimes(1));
    expect(mocks.review).toHaveBeenCalledWith({ schoolId: school, assignmentId, studentId: pupil,
      submissionId: latestId, score: 12, feedback: 'Good labels. Check the roots.' });
    expect(mocks.result).not.toHaveBeenCalled();
    expect(await screen.findByText('Uploaded work review saved.')).toBeDefined();
  });

  it('does not offer a review for an older submitted attempt when the newest is reviewed', async () => {
    mocks.uploads.mockResolvedValue([{ ...upload, id: 'old', attempt: 1, state: 'submitted' }, { ...upload, state: 'reviewed' }]);
    mount();
    await openUpload();
    expect(screen.queryByRole('button', { name: 'Save uploaded work review' })).toBeNull();
    expect(mocks.review).not.toHaveBeenCalled();
  });

  it('a private photo read error blocks marking and remains visible', async () => {
    mocks.signedUrl.mockRejectedValue(new Error('Photo access denied.'));
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Open uploaded work for Amari Example' }));
    expect(await screen.findByText('Photo access denied.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Save uploaded work review' })).toBeDisabled();
    expect(mocks.review).not.toHaveBeenCalled();
  });

  it('an unresolved staff identity cannot mark uploaded work', async () => {
    mocks.identity.mockResolvedValue(null);
    mount();
    await openUpload();
    expect(screen.getByRole('button', { name: 'Save uploaded work review' })).toBeDisabled();
    expect(mocks.review).not.toHaveBeenCalled();
  });

  it('paper review remains present alongside uploaded work', async () => {
    mount();
    expect(await screen.findByText(/Class Submissions Roster/)).toBeDefined();
    expect(screen.getByDisplayValue('Physical Notebook')).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Open uploaded work for Amari Example' })).toBeDefined();
  });
});
