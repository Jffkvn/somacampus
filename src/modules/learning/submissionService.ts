/**
 * Digital Learning Spine — photo-first student submissions (M4).
 *
 * Charter: docs/plans/2026-09-22-digital-learning-spine.md §8
 * Photo-first, not photo-only. Weak/mobile connectivity. History preserved.
 */
import { supabase } from '../../lib/supabase';

export type SubmissionState =
  | 'draft'
  | 'submitted'
  | 'late'
  | 'missing'
  | 'revision_requested'
  | 'resubmitted'
  | 'reviewed';

export type SubmissionAttachmentKind = 'photo' | 'text' | 'pdf' | 'document' | 'audio' | 'video';

export interface SubmissionAttachment {
  id: string;
  kind: SubmissionAttachmentKind;
  storagePath: string | null;
  mime: string | null;
  byteSize: number | null;
  sortOrder: number;
}

export interface LearningSubmission {
  id: string;
  schoolId: string;
  assignmentId: string;
  studentId: string;
  state: SubmissionState;
  attempt: number;
  submittedAt: string | null;
  late: boolean;
  textBody: string | null;
  attachments: SubmissionAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface SubmitWorkInput {
  schoolId: string;
  assignmentId: string;
  studentId: string;
  textBody?: string | null;
  /** Already-uploaded storage paths (photo-first pipeline). */
  photoStoragePaths?: string[];
  /** Optional typed/PDF paths for older learners. */
  fileStoragePaths?: Array<{ path: string; kind: SubmissionAttachmentKind; mime?: string }>;
}

const BUCKET = 'student-submissions';

function mapSubmission(r: any): LearningSubmission {
  return {
    id: r.id,
    schoolId: r.school_id,
    assignmentId: r.assignment_id,
    studentId: r.student_id,
    state: r.state,
    attempt: Number(r.attempt ?? 1),
    submittedAt: r.submitted_at ?? null,
    late: Boolean(r.late),
    textBody: r.text_body ?? null,
    attachments: (r.attachments ?? []).map((a: any) => ({
      id: a.id,
      kind: a.kind,
      storagePath: a.storage_path ?? null,
      mime: a.mime ?? null,
      byteSize: a.byte_size ?? null,
      sortOrder: Number(a.sort_order ?? 0),
    })),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export const submissionService = {
  /** Photo-first upload helper (already-compressed bytes from client). */
  async uploadWorkPhoto(
    schoolId: string,
    studentId: string,
    assignmentId: string,
    file: Blob,
    mime = 'image/jpeg',
  ): Promise<string> {
    const ext = mime.includes('png') ? 'png' : 'jpg';
    const path = `${schoolId}/${studentId}/${assignmentId}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime });
    if (error) throw new Error(`submissionService.uploadWorkPhoto: ${error.message}`);
    return path;
  },

  /**
   * Submit or resubmit work. Preserves history via attempt increments.
   * Late flag is derived from assignment due_date at submit time.
   */
  async submitWork(input: SubmitWorkInput): Promise<LearningSubmission> {
    const attachments: Array<Record<string, unknown>> = [];
    let sort = 0;
    for (const p of input.photoStoragePaths ?? []) {
      attachments.push({
        kind: 'photo',
        storage_path: p,
        mime: 'image/jpeg',
        sort_order: sort++,
      });
    }
    for (const f of input.fileStoragePaths ?? []) {
      attachments.push({
        kind: f.kind,
        storage_path: f.path,
        mime: f.mime ?? null,
        sort_order: sort++,
      });
    }

    const { data, error } = await supabase.rpc('submit_learning_work', {
      p_school_id: input.schoolId,
      p_assignment_id: input.assignmentId,
      p_student_id: input.studentId,
      p_text_body: input.textBody ?? null,
      p_attachments: attachments,
    });

    if (error || !data) {
      throw new Error(`submissionService.submitWork: ${error?.message ?? 'no row'}`);
    }

    const { data: row, error: readErr } = await supabase
      .from('learning_submissions')
      .select('*, attachments:learning_submission_attachments(*)')
      .eq('id', data)
      .maybeSingle();
    if (readErr) throw new Error(`submissionService.submitWork(read): ${readErr.message}`);
    return mapSubmission(row);
  },

  async listForAssignment(assignmentId: string, schoolId?: string): Promise<LearningSubmission[]> {
    let query = supabase
      .from('learning_submissions')
      .select('*, attachments:learning_submission_attachments(*)')
      .eq('assignment_id', assignmentId);
    if (schoolId) query = query.eq('school_id', schoolId);
    const { data, error } = await query
      .order('student_id', { ascending: true })
      .order('attempt', { ascending: false });
    if (error) throw new Error(`submissionService.listForAssignment: ${error.message}`);
    return (data ?? []).map(mapSubmission);
  },

  /** Private attachment access is bound to this exact school/pupil/work. */
  async getAttachmentUrl(submission: LearningSubmission, attachment: SubmissionAttachment): Promise<string> {
    const path = attachment.storagePath;
    if (!path || !submission.attachments.some(item => item.id === attachment.id && item.storagePath === path)) {
      throw new Error('This attachment does not match the selected uploaded work.');
    }
    const parts = path.split('/');
    if (parts.length !== 4 || parts[0] !== submission.schoolId || parts[1] !== submission.studentId || parts[2] !== submission.assignmentId ||
      parts.some(part => !part || part === '.' || part === '..' || /[\\%]/.test(part))) {
      throw new Error('The attachment path does not match this school, pupil and assignment.');
    }
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
    if (error || !data?.signedUrl) throw new Error(error?.message ?? 'The private attachment could not be opened.');
    return data.signedUrl;
  },

  /** One existing RPC writes feedback/result and marks the exact upload reviewed. */
  async recordHumanReview(input: {
    schoolId: string; assignmentId: string; studentId: string; submissionId: string;
    score: number | null; feedback: string;
  }): Promise<{ resultId: string }> {
    const [assignmentResult, latestResult] = await Promise.all([
      supabase.from('assignments').select('id, school_id, evidence_track, max_score').eq('id', input.assignmentId).eq('school_id', input.schoolId).maybeSingle(),
      supabase.from('learning_submissions').select('id, school_id, assignment_id, student_id, state, attempt')
        .eq('school_id', input.schoolId).eq('assignment_id', input.assignmentId).eq('student_id', input.studentId)
        .order('attempt', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (assignmentResult.error) throw new Error(assignmentResult.error.message);
    if (latestResult.error) throw new Error(latestResult.error.message);
    const assignment = assignmentResult.data;
    const latest = latestResult.data;
    if (!assignment || assignment.id !== input.assignmentId || assignment.school_id !== input.schoolId) {
      throw new Error('The assignment could not be verified for your school.');
    }
    if (!latest || latest.id !== input.submissionId) throw new Error('A newer attempt is available, or this work is no longer available. Reload before reviewing it.');
    if (latest.school_id !== input.schoolId || latest.assignment_id !== input.assignmentId || latest.student_id !== input.studentId) {
      throw new Error('The uploaded work does not match the selected pupil and assignment.');
    }
    if (!['submitted', 'late', 'resubmitted', 'revision_requested'].includes(latest.state)) {
      throw new Error('This attempt is already reviewed or has not been submitted. Reload the uploaded work.');
    }
    const formal = assignment.evidence_track === 'formal_graded';
    if (!formal && assignment.evidence_track !== 'diagnostic_evidence') throw new Error('The assignment review settings are incomplete.');
    const maximum = formal ? Number(assignment.max_score) : null;
    if (formal && (maximum === null || !Number.isFinite(maximum) || maximum <= 0)) throw new Error('The assignment needs a valid maximum score before it can be marked.');
    if (formal && (input.score === null || !Number.isFinite(input.score) || input.score < 0 || input.score > maximum!)) {
      throw new Error(`Enter a score between 0 and ${maximum}.`);
    }
    if (!formal && input.score !== null) throw new Error('Diagnostic homework receives feedback, not a formal score.');
    const { data, error } = await supabase.rpc('record_learning_result', {
      p_school_id: input.schoolId, p_student_id: input.studentId,
      p_assignment_id: input.assignmentId, p_submission_id: input.submissionId,
      // The RPC resolves auth.uid() -> people.id. An employee id is not a marker person id.
      p_marked_by: null, p_result_source: formal ? 'score' : 'observation',
      p_score: formal ? input.score : null, p_max_score: maximum, p_feedback: input.feedback.trim() || null,
    });
    if (error || typeof data !== 'string' || !data) throw new Error(error?.message ?? 'The server did not confirm the uploaded work review.');
    return { resultId: data };
  },

  async listForStudent(studentId: string): Promise<LearningSubmission[]> {
    const { data, error } = await supabase
      .from('learning_submissions')
      .select('*, attachments:learning_submission_attachments(*)')
      .eq('student_id', studentId)
      .order('submitted_at', { ascending: false, nullsFirst: false });
    if (error) throw new Error(`submissionService.listForStudent: ${error.message}`);
    return (data ?? []).map(mapSubmission);
  },

  /** Teacher marks reviewed / requests revision (state machine). */
  async markReview(
    submissionId: string,
    action: 'reviewed' | 'revision_requested',
  ): Promise<void> {
    const state = action === 'reviewed' ? 'reviewed' : 'revision_requested';
    const { error } = await supabase
      .from('learning_submissions')
      .update({
        state,
        reviewed_at: action === 'reviewed' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', submissionId);
    if (error) throw new Error(`submissionService.markReview: ${error.message}`);
  },
};

export { BUCKET as STUDENT_SUBMISSIONS_BUCKET };
