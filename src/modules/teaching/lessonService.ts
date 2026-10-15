/**
 * Teaching lesson service (Phase 2 slice).
 *
 * DB contracts:
 * - lessons: school_id, teacher_id, class_id, stream_id NULL, subject_id,
 *   timetable_entry_id NULL, curriculum_topic NULL, curriculum_objective NULL,
 *   lesson_status (5-valued CHECK), what_was_taught NULL,
 *   visible_lesson_note NOT NULL, started_at/completed_at NULL,
 *   submitted_at DEFAULT now(), attendance_session_id NULL.
 * - teacher_reflections: lesson_id -> lessons CASCADE,
 *   teacher_user_id = auth.uid(), reflection_text NOT NULL.
 *
 * Privacy rule: private reflection text is NEVER stored on the lessons row.
 * It lives only in teacher_reflections (strict author-only RLS).
 */
import { supabase } from '../../lib/supabase';
import type { LessonContext, LessonSubmission } from '../../types/domain';
import { toHHMM } from '../teacher/scheduleUtils';

const CURRICULUM_FRAMEWORK = 'Cambridge Primary';

// Mock-env guard, mirroring teacherService: never attempt network without a
// real Supabase URL (missing, placeholder, or mock).
function isMockEnv(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  return !url || url.includes('placeholder') || url.includes('mock');
}

/** FK fields that LessonSubmission does not carry (resolved by the caller). */
export interface LessonSubmitContext {
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  streamId?: string;
  curriculumTopic?: string;
  curriculumObjective?: string;
  curriculumObjectiveId?: string;
  teachingSequenceId?: string;
  objectiveIds?: string[];
}

const first = (v: unknown): any => (Array.isArray(v) ? v[0] : v);

function personName(teacher: any): string | null {
  const person = teacher ? first(teacher.people) : null;
  if (!person?.first_name) return null;
  return person.last_name ? `${person.first_name} ${person.last_name}` : person.first_name;
}

/**
 * Load the context for teaching/submitting a scheduled lesson.
 * In mock env returns a clearly-marked demo stub (no network).
 * Entry errors log the cause then throw (the page renders the message);
 * a failed prior-lesson lookup degrades to defaults (no previous summary,
 * topic falls back).
 */
export async function getLessonContext(
  timetableEntryId: string,
  date: string
): Promise<LessonContext> {
  if (isMockEnv()) {
    return {
      timetableEntryId,
      schoolId: 'mock-school',
      classId: 'mock-class',
      className: 'Demo Class',
      streamId: null,
      subjectId: 'mock-subject',
      subjectName: 'Demo Lesson',
      teacherId: 'mock-teacher',
      teacherName: 'Demo Teacher',
      date,
      startTime: '08:00',
      endTime: '09:00',
      curriculum: {
        framework: CURRICULUM_FRAMEWORK,
        level: 'Demo Level',
        topic: 'Demo Topic',
        objective: 'Demo Objective',
      },
      previousLessonSummary: undefined,
      relevantResourcesCount: 0,
    };
  }

  const { data: row, error } = await supabase
    .from('timetable_entries')
    .select(
      'id, timetable_id, class_id, stream_id, subject_id, teacher_id, room_name, start_time, end_time, timetables(school_id,is_active), subjects(id,name), classes(id,name,stage_level), streams(id,name), teacher:employees!timetable_entries_teacher_id_fkey(id, people(first_name,last_name))'
    )
    .eq('id', timetableEntryId)
    .maybeSingle();

  const r: any = row;

  if (!r) {
    console.error('getLessonContext: timetable entry load failed:', error ?? new Error('no row returned'));
    throw new Error(
      `Could not load lesson context for timetable entry ${timetableEntryId}.`
    );
  }
  const subj = first(r.subjects);
  const cls = first(r.classes);
  const stm = first(r.streams);
  const tch = first(r.teacher);
  const tt = first(r.timetables);

  const classId = r.class_id as string;
  const subjectId = r.subject_id as string;
  const className = cls?.name ?? '';
  const subjectName = subj?.name ?? 'Lesson';

  let latest: any = null;
  try {
    const { data, error: histErr } = await supabase
      .from('lessons')
      .select('curriculum_topic, curriculum_objective, visible_lesson_note, submitted_at')
      .eq('class_id', classId)
      .eq('subject_id', subjectId)
      .order('submitted_at', { ascending: false })
      .limit(1);
    if (!histErr && Array.isArray(data) && data.length > 0) latest = data[0];
  } catch (err) {
    console.warn('getLessonContext prior-lesson lookup failed, using defaults:', err);
  }

  // The teacher's own term plan is shown on the lesson card (LessonPlanTicks).
  return {
    timetableEntryId: r.id,
    schoolId: tt?.school_id ?? '',
    classId,
    className,
    streamId: (r.stream_id as string | null) ?? null,
    streamName: stm?.name ?? undefined,
    subjectId,
    subjectName,
    teacherId: r.teacher_id,
    teacherName: personName(tch) ?? 'Teacher',
    date,
    startTime: toHHMM(r.start_time) ?? String(r.start_time ?? '').slice(0, 5),
    endTime: toHHMM(r.end_time) ?? String(r.end_time ?? '').slice(0, 5),
    roomName: r.room_name ?? undefined,
    curriculum: {
      framework: CURRICULUM_FRAMEWORK,
      level: cls?.stage_level ?? className,
      topic: latest?.curriculum_topic || subjectName,
      objective: latest?.curriculum_objective || '',
    },
    previousLessonSummary: latest?.visible_lesson_note ?? undefined,
    relevantResourcesCount: 0,
  };
}

/**
 * Submit a lesson: insert the lessons row (never carrying reflection text),
 * then — only when a non-blank privateReflection is present — insert the
 * private text into teacher_reflections.
 * Links planned objectives to lesson_learning_objectives.
 */
export async function submitLesson(
  sub: LessonSubmission,
  ctx: LessonSubmitContext
): Promise<{ lessonId: string }> {
  if (isMockEnv()) {
    return { lessonId: `mock-lesson-${Date.now()}` };
  }

  // The server records the lesson: it takes the class, subject, teacher and times
  // from the timetable and refuses a lesson that has not started yet.
  const objectiveIds = (sub.objectiveIds && sub.objectiveIds.length > 0)
    ? sub.objectiveIds
    : (ctx.curriculumObjectiveId ? [ctx.curriculumObjectiveId] : []);
  const { data, error } = await supabase.rpc('record_lesson', {
    p_timetable_entry_id: sub.timetableEntryId,
    p_status: sub.status,
    p_what_was_taught: sub.whatWasTaught,
    p_visible_note: sub.visibleLessonNote,
    p_curriculum_topic: ctx.curriculumTopic ?? null,
    p_curriculum_objective: ctx.curriculumObjective ?? null,
    p_attendance_session_id: sub.attendanceSessionId ?? null,
    p_objective_ids: objectiveIds,
    p_lesson_date: sub.lessonDate ?? null,
    p_unit_id: sub.unitId ?? null,
  });
  if (error || typeof data !== 'string') {
    // The server's reason is written for the teacher (for example, the lesson has not started yet).
    throw new Error(error?.message ? `The lesson could not be recorded: ${error.message}` : 'Could not submit lesson. Please try again.');
  }
  const lessonId = data;

  if (sub.privateReflection?.trim()) {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = (userData as any)?.user?.id;
      if (!uid) {
        console.warn('submitLesson: no signed-in user, skipping private reflection.');
        return { lessonId };
      }
      const { error: reflErr } = await supabase.from('teacher_reflections').insert({
        lesson_id: lessonId,
        teacher_user_id: uid,
        reflection_text: sub.privateReflection,
      });
      if (reflErr) {
        console.warn('submitLesson: private reflection insert failed, lesson kept:', reflErr);
      }
    } catch (err) {
      console.warn('submitLesson: private reflection insert failed, lesson kept:', err);
    }
  }

  return { lessonId };
}

/** A lesson already recorded for its day, as school leadership and the teacher read it. */
export interface RecordedLesson {
  status: LessonSubmission['status'];
  whatWasTaught: string | null;
  visibleNote: string;
  recordedLate: boolean;
  submittedAt: string | null;
  /** 'teacher', or 'principal' / 'admin' when leadership recorded it for the teacher. */
  recordedByRole: 'teacher' | 'principal' | 'admin' | null;
  goals: Array<{ code: string; description: string }>;
}

/** The record for a timetabled lesson on a given day, if there is one. Private reflections are never included. */
export async function getRecordedLesson(timetableEntryId: string, lessonDate: string): Promise<RecordedLesson | null> {
  const { data, error } = await supabase.from('lessons')
    .select('id, lesson_status, what_was_taught, visible_lesson_note, recorded_late, recorded_by_role, submitted_at, lesson_learning_objectives(learning_objectives(code, description))')
    .eq('timetable_entry_id', timetableEntryId).eq('lesson_date', lessonDate).maybeSingle();
  if (error) throw new Error(`The lesson record could not be loaded: ${error.message}`);
  if (!data) return null;
  const links = (Array.isArray((data as any).lesson_learning_objectives) ? (data as any).lesson_learning_objectives : []) as any[];
  return {
    status: (data as any).lesson_status, whatWasTaught: (data as any).what_was_taught ?? null, visibleNote: (data as any).visible_lesson_note ?? '',
    recordedLate: Boolean((data as any).recorded_late), submittedAt: (data as any).submitted_at ?? null,
    recordedByRole: (data as any).recorded_by_role ?? null,
    goals: links.map((l) => (Array.isArray(l.learning_objectives) ? l.learning_objectives[0] : l.learning_objectives))
      .filter(Boolean).map((g: any) => ({ code: g.code, description: g.description })),
  };
}
