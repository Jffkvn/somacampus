/**
 * Digital Learning Spine M6 — learning cockpit service.
 *
 * Assembles Student Today and Teacher marking/at-risk payloads from the
 * spine tables (learning_activities, learning_submissions, learning_results,
 * assignments). Fail closed on DB errors. Honest empties on mock/empty.
 *
 * AI never writes score/grade/marks (charter LOCKED #10).
 */
import { supabase } from '../../lib/supabase';
import {
  buildStudentCockpit,
  buildTeacherCockpit,
  type MarkingSeed,
  type WorkFollowUp,
  type StudentLearningCockpit,
  type TeacherLearningCockpit,
  type WorkSeed,
} from './learningCockpitDomain';

const isMockEnv = (): boolean =>
  process.env.NODE_ENV === 'test' ||
  !import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
  import.meta.env.VITE_SUPABASE_URL.includes('mock');

const isUUID = (v: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function todayOnly(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export async function resolveStudentId(studentIdOrEmail: string): Promise<string> {
  if (isUUID(studentIdOrEmail)) return studentIdOrEmail;
  const { data: peopleRows, error: personError } = await supabase
    .from('people')
    .select('id')
    .eq('email', studentIdOrEmail);
  if (personError) throw new Error(`learningCockpit.resolveStudentId: ${personError.message}`);
  const personIds = [...new Set(((peopleRows ?? []) as any[]).map((p) => String(p.id)))];
  if (personIds.length === 0) {
    throw new Error(`learningCockpit: student ${studentIdOrEmail} not found`);
  }
  const { data: studentRows, error: studentError } = await supabase
    .from('students')
    .select('id')
    .in('person_id', personIds);
  if (studentError) throw new Error(`learningCockpit.resolveStudentId(students): ${studentError.message}`);
  const students = (studentRows ?? []) as any[];
  if (students.length === 0) {
    throw new Error(`learningCockpit: no student record for ${studentIdOrEmail}`);
  }
  if (students.length > 1) {
    throw new Error(
      `learningCockpit: ${students.length} student records resolve to ${studentIdOrEmail}`,
    );
  }
  return String(students[0].id);
}

/**
 * The signed-in pupil's student id, found through their sign-in. Works for every pupil,
 * including those who sign in with an admission number and have no email.
 */
export async function resolveMyStudentId(authUserId: string): Promise<string> {
  const { data, error } = await supabase.from('students')
    .select('id, person:people!inner(auth_user_id)').eq('person.auth_user_id', authUserId).limit(2);
  if (error) throw new Error(`learningCockpit.resolveMyStudentId: ${error.message}`);
  const rows = (data ?? []) as Array<{ id: string }>;
  if (rows.length !== 1) throw new Error(rows.length ? 'More than one pupil record uses this sign-in.' : 'No pupil record uses this sign-in.');
  return String(rows[0].id);
}

function emptyStudentCockpit(): StudentLearningCockpit {
  return buildStudentCockpit([], todayOnly());
}

function emptyTeacherCockpit(): TeacherLearningCockpit {
  return buildTeacherCockpit([], [], Date.now());
}

export const learningCockpitService = {
  /**
   * Student Today learning cockpit. Combines published activities from the
   * learner's offerings with assignment work and their latest submissions
   * / results. Online-only learners never require class rows.
   */
  async getStudentCockpit(studentIdOrEmail: string, schoolId: string, asOf?: Date): Promise<StudentLearningCockpit> {
    if (isMockEnv()) return emptyStudentCockpit();
    const studentId = await resolveStudentId(studentIdOrEmail);
    const day = todayOnly(asOf ?? new Date());

    // Offerings this learner is actively enrolled in (online spine).
    const { data: enrolments, error: enrolErr } = await supabase
      .from('online_enrolments')
      .select('offering_id')
      .eq('school_id', schoolId)
      .eq('student_id', studentId)
      .eq('status', 'active');
    if (enrolErr) throw new Error(`learningCockpit.getStudentCockpit: ${enrolErr.message}`);
    const offeringIds = [...new Set(((enrolments ?? []) as any[]).map((e) => String(e.offering_id)))];

    // Published activities for those offerings.
    let activityRows: any[] = [];
    if (offeringIds.length > 0) {
      const { data: acts, error: actErr } = await supabase
        .from('learning_activities')
        .select('id, title, activity_type, assigned_date, due_date, is_published, online_offering_id, teaching_sequence_id')
        .in('online_offering_id', offeringIds)
        .eq('is_published', true)
        .order('sort_order', { ascending: true });
      if (actErr) throw new Error(`learningCockpit.activities: ${actErr.message}`);
      activityRows = (acts ?? []) as any[];
    }

    // Assignments already on the learner's roster (class + offering origins).
    const { data: roster, error: rosterErr } = await supabase
      .from('student_submissions')
      .select(
        'id, assignment_id, submission_status, teacher_review_status, teacher_feedback, score, assignment:assignments!student_submissions_assignment_id_fkey(id, title, due_date, subjects(name))',
      )
      .eq('student_id', studentId);
    if (rosterErr) throw new Error(`learningCockpit.roster: ${rosterErr.message}`);
    const rosterRows = ((roster ?? []) as any[]).filter((r) => String(r.student_id) === studentId || !r.student_id);

    // Spine photo submissions + results for feedback/progress.
    const { data: photoSubs, error: photoErr } = await supabase
      .from('learning_submissions')
      .select('id, assignment_id, state, attempt, submitted_at, late')
      .eq('school_id', schoolId)
      .eq('student_id', studentId)
      .order('attempt', { ascending: false });
    if (photoErr) throw new Error(`learningCockpit.submissions: ${photoErr.message}`);

    const { data: results, error: resultErr } = await supabase
      .from('learning_results')
      .select('id, student_id, learning_activity_id, assignment_id, score, max_score, feedback, marked_at, result_source')
      .eq('school_id', schoolId)
      .eq('student_id', studentId)
      .order('marked_at', { ascending: false });
    if (resultErr) throw new Error(`learningCockpit.results: ${resultErr.message}`);

    const latestPhotoByAssignment = new Map<string, any>();
    for (const s of ((photoSubs ?? []) as any[]) ?? []) {
      const key = String(s.assignment_id);
      const prev = latestPhotoByAssignment.get(key);
      if (!prev || Number(s.attempt) > Number(prev.attempt)) latestPhotoByAssignment.set(key, s);
    }

    const resultByActivity = new Map<string, any>();
    const resultByAssignment = new Map<string, any>();
    for (const r of ((results ?? []) as any[]) ?? []) {
      if (r.learning_activity_id) {
        const k = String(r.learning_activity_id);
        if (!resultByActivity.has(k)) resultByActivity.set(k, r);
      }
      if (r.assignment_id) {
        const k = String(r.assignment_id);
        if (!resultByAssignment.has(k)) resultByAssignment.set(k, r);
      }
    }

    const seeds: WorkSeed[] = [];

    for (const a of activityRows) {
      const id = String(a.id);
      const result = resultByActivity.get(id);
      seeds.push({
        id: `activity:${id}`,
        source: 'activity',
        title: String(a.title ?? 'Learning activity'),
        dueDate: a.due_date ? String(a.due_date) : null,
        assignedDate: a.assigned_date ? String(a.assigned_date) : null,
        activityType: a.activity_type ? String(a.activity_type) : null,
        isPublished: Boolean(a.is_published),
        submissionState: result ? 'reviewed' : null,
        hasResult: Boolean(result),
        score: result?.score != null ? Number(result.score) : null,
        maxScore: result?.max_score != null ? Number(result.max_score) : null,
        feedback: result?.feedback ? String(result.feedback) : null,
        markedAt: result?.marked_at ? String(result.marked_at) : null,
      });
    }

    for (const r of rosterRows) {
      const assignmentId = String(r.assignment_id);
      const assignment = Array.isArray(r.assignment) ? r.assignment[0] : r.assignment;
      const photo = latestPhotoByAssignment.get(assignmentId);
      const result = resultByAssignment.get(assignmentId);
      const submissionState =
        photo?.state ??
        (r.submission_status === 'submitted' || r.submission_status === 'graded'
          ? 'submitted'
          : r.submission_status === 'missing'
            ? 'missing'
            : null);
      seeds.push({
        id: `assignment:${assignmentId}`,
        source: 'assignment',
        title: assignment?.title ? String(assignment.title) : 'Assignment',
        subject: assignment?.subjects?.name ? String(assignment.subjects.name) : null,
        dueDate: assignment?.due_date ? String(assignment.due_date) : null,
        submissionState,
        hasResult: Boolean(result) || r.submission_status === 'graded',
        score: result?.score != null ? Number(result.score) : r.score != null ? Number(r.score) : null,
        maxScore: result?.max_score != null ? Number(result.max_score) : null,
        feedback: result?.feedback
          ? String(result.feedback)
          : r.teacher_feedback
            ? String(r.teacher_feedback)
            : null,
        markedAt: result?.marked_at ? String(result.marked_at) : null,
      });
    }

    return buildStudentCockpit(seeds, day);
  },

  /** Work received and specific follow-ups for this teacher's published assignments. */
  async getTeacherCockpit(teacherIdOrEmail: string, schoolId: string, asOf?: Date): Promise<TeacherLearningCockpit> {
    if (import.meta.env.MODE === 'test' && isMockEnv()) return { ...emptyTeacherCockpit(), followUps: [] };
    if (!schoolId) throw new Error('Select a school before loading homework.');
    if (!import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL.includes('placeholder')) {
      throw new Error('The school database is not configured.');
    }
    const date = asOf ?? new Date();
    const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    let teacherId = teacherIdOrEmail;
    if (!isUUID(teacherId)) {
      const { data: peopleRows, error } = await supabase.from('people').select('id').eq('email', teacherIdOrEmail);
      if (error) throw new Error(`Homework staff identity: ${error.message}`);
      const personIds = [...new Set(((peopleRows ?? []) as any[]).map(p => String(p.id)))];
      if (!personIds.length) throw new Error('No staff account is linked to this login.');
      const { data: employees, error: employeeError } = await supabase.from('employees').select('id').in('person_id', personIds).eq('school_id', schoolId).eq('status', 'active');
      if (employeeError) throw new Error(`Homework staff identity: ${employeeError.message}`);
      if (employees?.length !== 1) throw new Error('A unique active staff account could not be found for this school.');
      teacherId = employees[0].id;
    }
    const { data: assignments, error: assignError } = await supabase.from('assignments')
      .select('id, title, due_date, submission_type, status, class_id, stream_id, subjects(name), classes(name), streams(name)')
      .eq('school_id', schoolId).eq('teacher_id', teacherId).eq('status', 'published');
    if (assignError) throw new Error(`Homework assignments: ${assignError.message}`);
    const assignmentRows = ((assignments ?? []) as any[]).filter(a => a.status === 'published');
    const assignmentIds = assignmentRows.map(a => String(a.id));
    if (!assignmentIds.length) return { ...emptyTeacherCockpit(), followUps: [] };
    const assignmentById = new Map(assignmentRows.map(a => [String(a.id), a]));
    const one = (value: any) => Array.isArray(value) ? value[0] : value;
    const context = (a: any) => ({
      title: a.title,
      subjectName: one(a.subjects)?.name ?? null,
      className: [one(a.classes)?.name, one(a.streams)?.name].filter(Boolean).join(' ') || null,
      workKind: a.submission_type ?? null,
    });
    // Fetch every attempt, including reviewed work, before choosing the newest.
    const [rosterResult, photoResult] = await Promise.all([
      supabase.from('student_submissions').select('id, student_id, assignment_id, participation_status, submission_status, teacher_review_status, work_type, submitted_at')
        .eq('school_id', schoolId).in('assignment_id', assignmentIds),
      supabase.from('learning_submissions').select('id, student_id, assignment_id, state, attempt, submitted_at, late, attachments:learning_submission_attachments(id)')
        .eq('school_id', schoolId).in('assignment_id', assignmentIds),
    ]);
    if (rosterResult.error) throw new Error(`Homework register: ${rosterResult.error.message}`);
    if (photoResult.error) throw new Error(`Homework uploads: ${photoResult.error.message}`);
    const roster = ((rosterResult.data ?? []) as any[]).filter(r => r.participation_status !== 'excused' && r.participation_status !== 'not_required');
    const excluded = new Set(((rosterResult.data ?? []) as any[]).filter(r => ['excused', 'not_required'].includes(r.participation_status)).map(r => `${r.student_id}:${r.assignment_id}`));
    const latest = new Map<string, any>();
    for (const photo of (photoResult.data ?? []) as any[]) {
      const key = `${photo.student_id}:${photo.assignment_id}`;
      if (photo.state === 'draft' || excluded.has(key) || !assignmentById.has(String(photo.assignment_id))) continue;
      const old = latest.get(key);
      if (!old || Number(photo.attempt) > Number(old.attempt) || (Number(photo.attempt) === Number(old.attempt) && String(photo.submitted_at ?? '') > String(old.submitted_at ?? ''))) latest.set(key, photo);
    }
    const studentIds = [...new Set([...roster.map(r => String(r.student_id)), ...[...latest.values()].map(p => String(p.student_id))])];
    const names = new Map<string, string>();
    if (studentIds.length) {
      const { data: students, error } = await supabase.from('students').select('id, person:people!students_person_id_fkey(first_name, last_name)').in('id', studentIds);
      if (error) throw new Error(`Homework pupil names: ${error.message}`);
      for (const pupil of (students ?? []) as any[]) {
        const person = one(pupil.person);
        const name = [person?.first_name, person?.last_name].filter(Boolean).join(' ').trim();
        if (name) names.set(String(pupil.id), name);
      }
    }
    const marking: MarkingSeed[] = [];
    const received = new Set<string>();
    for (const [key, photo] of latest) {
      if (['submitted', 'late', 'resubmitted', 'reviewed'].includes(photo.state)) received.add(key);
      if (!['submitted', 'late', 'resubmitted'].includes(photo.state)) continue;
      const a = assignmentById.get(String(photo.assignment_id))!;
      marking.push({ ...context(a), submissionId: String(photo.id), studentId: String(photo.student_id), studentName: names.get(String(photo.student_id)) ?? null,
        assignmentId: String(photo.assignment_id), learningActivityId: null, state: String(photo.state), attempt: Number(photo.attempt), submittedAt: photo.submitted_at ?? null,
        late: Boolean(photo.late), photoCount: Array.isArray(photo.attachments) ? photo.attachments.length : 0, receivedVia: 'upload' });
    }
    const followUps: WorkFollowUp[] = [];
    for (const row of roster) {
      const a = assignmentById.get(String(row.assignment_id));
      if (!a) continue;
      const key = `${row.student_id}:${row.assignment_id}`;
      const hasReceived = received.has(key);
      const reviewed = row.teacher_review_status === 'reviewed';
      const submitted = ['submitted', 'late'].includes(row.submission_status);
      // A reviewed upload never resurrects an older unreviewed paper placeholder.
      if (submitted && row.teacher_review_status === 'unreviewed' && !hasReceived && !latest.has(key)) {
        marking.push({ ...context(a), submissionId: String(row.id), studentId: String(row.student_id), studentName: names.get(String(row.student_id)) ?? null,
          assignmentId: String(row.assignment_id), learningActivityId: null, state: row.submission_status, attempt: 1, submittedAt: row.submitted_at ?? null,
          late: row.submission_status === 'late', photoCount: 0, receivedVia: ['notebook', 'written'].includes(row.work_type) ? 'paper' : 'recorded' });
      }
      const dueDate = a.due_date ? String(a.due_date).slice(0, 10) : null;
      let reason: WorkFollowUp['reason'] | null = null;
      if (latest.get(key)?.state === 'revision_requested' || (!reviewed && row.teacher_review_status === 'revision_requested' && !hasReceived)) reason = 'Revision requested';
      else if (!reviewed && !submitted && !hasReceived && row.submission_status === 'missing') reason = 'Recorded as missing';
      else if (!reviewed && !submitted && !hasReceived && dueDate && dueDate < day) reason = 'Receipt not yet recorded';
      if (reason) followUps.push({ ...context(a), studentId: String(row.student_id), studentName: names.get(String(row.student_id)) ?? null,
        assignmentId: String(row.assignment_id), dueDate, reason });
    }
    followUps.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.title.localeCompare(b.title));
    // No academic-risk inference from optional digital uploads or paper receipt.
    const view = buildTeacherCockpit(marking, [], date.getTime());
    return { ...view, followUps, stats: { ...view.stats, overdueMissing: followUps.length } };
  },
};
