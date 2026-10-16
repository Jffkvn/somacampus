import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LearningSubmission } from '../modules/learning/submissionService';
const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), signed: vi.fn(), storage: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc, storage: { from: mocks.storage } } }));
import { submissionService } from '../modules/learning/submissionService';

const school = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const assignmentId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const studentId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const submissionId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const input = { schoolId: school, assignmentId, studentId, submissionId, score: 12, feedback: 'Reviewed by the teacher.' };
let rows: Record<string, any>;
beforeEach(() => {
  vi.clearAllMocks();
  rows = { assignments: { id: assignmentId, school_id: school, evidence_track: 'formal_graded', max_score: 20 },
    learning_submissions: { id: submissionId, school_id: school, assignment_id: assignmentId, student_id: studentId, state: 'submitted', attempt: 2 } };
  mocks.from.mockImplementation(table => {
    const q: any = {};
    for (const op of ['select', 'eq', 'order', 'limit']) q[op] = () => q;
    q.maybeSingle = () => Promise.resolve({ data: rows[table], error: null });
    return q;
  });
  mocks.rpc.mockResolvedValue({ data: 'ffffffff-ffff-ffff-ffff-ffffffffffff', error: null });
  mocks.storage.mockReturnValue({ createSignedUrl: mocks.signed });
  mocks.signed.mockResolvedValue({ data: { signedUrl: 'https://files.example.test/private.jpg' }, error: null });
});

describe('existing submission domain human review', () => {
  it('records one gradebook RPC with exact submission identity and server-resolved marker', async () => {
    await expect(submissionService.recordHumanReview(input)).resolves.toEqual({ resultId: 'ffffffff-ffff-ffff-ffff-ffffffffffff' });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('record_learning_result', expect.objectContaining({
      p_school_id: school, p_student_id: studentId, p_assignment_id: assignmentId, p_submission_id: submissionId,
      p_marked_by: null, p_score: 12, p_max_score: 20, p_result_source: 'score',
    }));
  });
  it('rejects a replaced attempt before writing a result', async () => {
    rows.learning_submissions.id = 'newer-attempt';
    rows.learning_submissions.attempt = 3;
    await expect(submissionService.recordHumanReview(input)).rejects.toThrow(/newer attempt/i);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('rejects scores outside the current assignment maximum', async () => {
    await expect(submissionService.recordHumanReview({ ...input, score: 21 })).rejects.toThrow(/between 0 and 20/i);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('diagnostic work accepts feedback without inventing a score', async () => {
    rows.assignments.evidence_track = 'diagnostic_evidence';
    await submissionService.recordHumanReview({ ...input, score: null });
    expect(mocks.rpc).toHaveBeenCalledWith('record_learning_result', expect.objectContaining({ p_score: null, p_max_score: null, p_result_source: 'observation' }));
  });
  it('failed result writes throw instead of reporting a saved review', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Permission denied' } });
    await expect(submissionService.recordHumanReview(input)).rejects.toThrow('Permission denied');
  });
  it('private photo access uses the student-submissions bucket and a short-lived signed URL', async () => {
    const photo = { id: 'attachment', storagePath: `${school}/${studentId}/${assignmentId}/photo.jpg`, kind: 'photo' as const, mime: 'image/jpeg', byteSize: 40, sortOrder: 0 };
    const submission = { id: submissionId, schoolId: school, assignmentId, studentId, attachments: [photo] } as LearningSubmission;
    await expect(submissionService.getAttachmentUrl(submission, photo)).resolves.toBe('https://files.example.test/private.jpg');
    expect(mocks.storage).toHaveBeenCalledWith('student-submissions');
    expect(mocks.signed).toHaveBeenCalledWith(photo.storagePath, 300);
  });
  it('rejects an attachment path outside its real school/pupil/assignment', async () => {
    const photo = { id: 'attachment', storagePath: `another-school/${studentId}/${assignmentId}/photo.jpg`, kind: 'photo' as const, mime: 'image/jpeg', byteSize: 40, sortOrder: 0 };
    const submission = { id: submissionId, schoolId: school, assignmentId, studentId, attachments: [photo] } as LearningSubmission;
    await expect(submissionService.getAttachmentUrl(submission, photo)).rejects.toThrow(/does not match/i);
    expect(mocks.signed).not.toHaveBeenCalled();
  });
});
