import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from } }));
import { learningCockpitService } from '../modules/learning/learningCockpitService';

const teacherId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
let rows: Record<string, any[]>;
let nodeEnv: string | undefined;
beforeEach(() => {
  nodeEnv = process.env.NODE_ENV; process.env.NODE_ENV = 'development';
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  rows = { assignments: [{ id: 'assignment', title: 'Parts of a plant', status: 'published', submission_type: 'homework', due_date: '2026-10-12', class_id: 'class', classes: { name: 'Year 3' }, streams: { name: 'Blue' }, subjects: { name: 'Science' } }], student_submissions: [], learning_submissions: [], students: [{ id: 'pupil', person: { first_name: 'Amari', last_name: 'Example' } }] };
  from.mockImplementation((table: string) => {
    const q: any = { then: (ok: any, fail: any) => Promise.resolve({ data: table === 'assignments' ? rows.assignments.map(a => ({ ...a, roster: rows.student_submissions.map(r => ({ ...r, pupil: rows.students.find(p => p.id === r.student_id) })), photos: rows.learning_submissions.map(r => ({ ...r, pupil: rows.students.find(p => p.id === r.student_id) })) })) : rows[table] ?? [], error: null }).then(ok, fail) };
    for (const op of ['select', 'eq', 'in', 'order']) q[op] = () => q;
    return q;
  });
});
afterEach(() => { process.env.NODE_ENV = nodeEnv; vi.unstubAllEnvs(); });

describe('Teacher homework summaries describe work, not pupil risk', () => {
  it('includes subject, class and assessment type for marking', async () => {
    rows.learning_submissions = [{ id: 'photo', student_id: 'pupil', assignment_id: 'assignment', state: 'submitted', attempt: 1, submitted_at: '2026-10-12', attachments: [] }];
    const view = await learningCockpitService.getTeacherCockpit(teacherId, 'school', new Date('2026-10-13T10:00:00Z'));
    expect(view.markingQueue[0]).toMatchObject({ subjectName: 'Science', className: 'Year 3 Blue', workKind: 'homework' });
  });
  it('does not resurrect an older upload after the latest attempt is reviewed', async () => {
    rows.learning_submissions = [
      { id: 'old', student_id: 'pupil', assignment_id: 'assignment', state: 'submitted', attempt: 1, submitted_at: '2026-10-10' },
      { id: 'new', student_id: 'pupil', assignment_id: 'assignment', state: 'reviewed', attempt: 2, submitted_at: '2026-10-12' },
    ];
    const view = await learningCockpitService.getTeacherCockpit(teacherId, 'school');
    expect(view.markingQueue).toHaveLength(0);
  });
  it('includes paper work received for marking without reporting an absent online upload', async () => {
    rows.student_submissions = [{ id: 'paper', student_id: 'pupil', assignment_id: 'assignment', submission_status: 'submitted', teacher_review_status: 'unreviewed', participation_status: 'expected', work_type: 'notebook', submitted_at: '2026-10-12' }];
    const view = await learningCockpitService.getTeacherCockpit(teacherId, 'school');
    expect(view.markingQueue).toHaveLength(1);
    expect(view.followUps).toHaveLength(0);
  });
  it('follow-ups name the work and due date, while excused pupils are excluded', async () => {
    rows.student_submissions = [
      { id: 'expected', student_id: 'pupil', assignment_id: 'assignment', submission_status: 'pending', participation_status: 'expected' },
      { id: 'excused', student_id: 'excused-pupil', assignment_id: 'assignment', submission_status: 'missing', participation_status: 'excused' },
    ];
    const view = await learningCockpitService.getTeacherCockpit(teacherId, 'school', new Date('2026-10-13T10:00:00Z'));
    expect(view.followUps).toHaveLength(1);
    expect(view.followUps?.[0]).toMatchObject({ assignmentId: 'assignment', title: 'Parts of a plant', subjectName: 'Science', dueDate: '2026-10-12', reason: 'Receipt not yet recorded' });
    expect(view.atRisk.every(p => p.daysSinceLastWork !== 30)).toBe(true);
  });
  it('a fresh resubmission clears the previous revision follow-up', async () => {
    rows.student_submissions = [{ id: 'paper', student_id: 'pupil', assignment_id: 'assignment', submission_status: 'submitted', participation_status: 'expected', teacher_review_status: 'revision_requested' }];
    rows.learning_submissions = [{ id: 'new', student_id: 'pupil', assignment_id: 'assignment', state: 'resubmitted', attempt: 2, submitted_at: '2026-10-13' }];
    const view = await learningCockpitService.getTeacherCockpit(teacherId, 'school');
    expect(view.markingQueue.map(item => item.submissionId)).toEqual(['new']);
    expect(view.followUps).toHaveLength(0);
  });
  it('a private unsubmitted draft cannot hide work already handed in', async () => {
    rows.learning_submissions = [
      { id: 'handed-in', student_id: 'pupil', assignment_id: 'assignment', state: 'submitted', attempt: 1, submitted_at: '2026-10-12' },
      { id: 'draft', student_id: 'pupil', assignment_id: 'assignment', state: 'draft', attempt: 2 },
    ];
    const view = await learningCockpitService.getTeacherCockpit(teacherId, 'school');
    expect(view.markingQueue.map(item => item.submissionId)).toEqual(['handed-in']);
  });

});
