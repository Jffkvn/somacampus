// Phase A2: Pure tenant/objective guard for ai-teaching-assistant.
// No Deno or network imports — importable from vitest AND Deno Edge.
// All I/O goes through the injected GroundingStore (mocked in tests,
// Supabase service-role client in production).

export interface UserRoleRow {
  school_id: string;
  role_id: string;
}

export interface TenantIds {
  schoolId?: string | null;
  teacherId?: string | null;
  classId?: string | null;
  streamId?: string | null;
  subjectId?: string | null;
  studentId?: string | null;
  resourceIds?: string[];
}

export interface GroundingStore {
  getUserRoles(userId: string): Promise<UserRoleRow[]>;
  getClassSchool(classId: string): Promise<string | null>;
  getStreamSchool(streamId: string): Promise<string | null>;
  getSubjectSchool(subjectId: string): Promise<string | null>;
  getEmployeeSchool(employeeId: string): Promise<string | null>;
  /** auth.uid() → people → employees within schoolId (caller identity). */
  getEmployeeIdForAuthUser(userId: string, schoolId: string): Promise<string | null>;
  isStudentInSchool(studentId: string, schoolId: string): Promise<boolean>;
  getResourceSchool(resourceId: string): Promise<string | null>;
  objectiveExists(code: string): Promise<boolean>;
  canTeachClassSubject?(teacherId: string, schoolId: string, classId: string, subjectId: string): Promise<boolean>;
  objectiveMatchesTeachingContext?(schoolId: string, classId: string, subjectId: string, objectiveId: string, code: string): Promise<boolean>;
  classMatchesWorksheetLevel?(schoolId: string, classId: string, level: string): Promise<boolean>;
  getScheme?(schemeId: string): Promise<{ schoolId: string; status: string; createdByEmployeeId: string | null } | null>;
  getTimetableEntry?(entryId: string): Promise<{ schoolId: string; teacherId: string } | null>;
}

/** Photos of plan pages, already reduced in size by the app. */
export const TERM_PLAN_MAX_PAGES = 4;
export const TERM_PLAN_MAX_PAGE_CHARS = 3_000_000;
/** Lesson notes: up to 2 photos, or one voice recording of a few minutes. */
export const LESSON_NOTE_MAX_PAGES = 2;
export const LESSON_NOTE_MAX_AUDIO_CHARS = 4_000_000;
export const AUDIO_DATA_URL = /^data:audio\/(webm|mp4|mpeg|mp3|wav|x-m4a|m4a)(;[a-z]+=[^;,]+)*;base64,[A-Za-z0-9+/=]+$/;

import { HttpError } from './httpError.ts';
export { HttpError } from './httpError.ts';

export function extractBearerToken(authHeader: string | null | undefined): string | null {
  if (!authHeader) return null;
  const m = authHeader.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() || null : null;
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

/** Collect tenant IDs from either top-level payload or nested lessonContext (back-compat). */
export function extractTenantIds(action: string, payload: Record<string, any>): TenantIds {
  const p = payload ?? {};
  const ctx = (p.lessonContext ?? {}) as Record<string, any>;
  const singleResource =
    asString(p.resourceId) ?? asString(p.resourceIdUsed) ?? asString(p.adaptedResourceId);
  const arr = Array.isArray(p.resourceIds)
    ? p.resourceIds.filter((r: unknown) => typeof r === "string" && (r as string).trim())
    : [];
  if (singleResource) arr.push(singleResource);

  void action;
  return {
    schoolId: asString(p.schoolId) ?? asString(ctx.schoolId) ?? asString(p.school_id),
    teacherId: asString(p.teacherId) ?? asString(ctx.teacherId) ?? asString(p.teacher_id),
    classId: asString(p.classId) ?? asString(ctx.classId) ?? asString(p.class_id),
    streamId: asString(p.streamId) ?? asString(ctx.streamId) ?? asString(p.stream_id),
    subjectId: asString(p.subjectId) ?? asString(ctx.subjectId) ?? asString(p.subject_id),
    studentId: asString(p.studentId) ?? asString(p.student_id),
    resourceIds: arr,
  };
}

/** Normalize objective code across actions (generate/extract use objectiveCode, suggest uses curriculumObjective). */
export function extractObjectiveCode(_action: string, payload: Record<string, any>): string | null {
  const p = payload ?? {};
  return (
    asString(p.objectiveCode) ??
    asString(p.curriculumObjective) ??
    asString(p.objective_code) ??
    null
  );
}

export interface AuthorizedTenant {
  schoolId: string;
  roleId: string;
  /** Caller's employee id in schoolId (auth.uid() → people → employees). */
  teacherId: string | null;
}

/**
 * Server-side grounding gate. Throws HttpError:
 *  403 when schoolId missing / no role / any supplied ID is cross-tenant /
 *      supplied teacherId is not the authenticated caller,
 *  400 when objective code missing or unknown (never invent).
 */
export async function authorizeAndValidate(
  store: GroundingStore,
  userId: string,
  action: string,
  payload: Record<string, any>
): Promise<AuthorizedTenant> {
  const ids = extractTenantIds(action, payload);

  if (!ids.schoolId) {
    throw new HttpError(403, "TENANT_MISSING", "schoolId is required for tenant grounding.");
  }
  const schoolId = ids.schoolId;

  const roles = await store.getUserRoles(userId);
  const teachingDraft = ['generate_worksheet', 'generate_quiz', 'generate_assignment', 'generate_assignment_draft', 'read_term_plan', 'check_term_plan', 'read_lesson_notes', 'transcribe_lesson_note'].includes(action);
  const staffRoles = ['teacher', 'admin', 'principal', 'director'];
  const match = roles.find((r) => r.school_id === schoolId && (!teachingDraft || staffRoles.includes(r.role_id)));
  if (!match) {
    throw new HttpError(
      403,
      "TENANT_FORBIDDEN",
      teachingDraft ? "A school staff role is required to prepare teaching work." : "Caller has no role for the requested school."
    );
  }

  // Identity binding: client-supplied teacherId must be THIS caller's employee
  // row in the school — same-school membership alone is not enough (Teacher A
  // cannot act as Teacher B). Prefer the server-resolved employee id.
  const callerEmployeeId = await store.getEmployeeIdForAuthUser(userId, schoolId);
  if (ids.teacherId) {
    if (!callerEmployeeId || ids.teacherId !== callerEmployeeId) {
      throw new HttpError(
        403,
        "TEACHER_ID_MISMATCH",
        "teacherId must be the authenticated caller's employee id for this school."
      );
    }
    const s = await store.getEmployeeSchool(ids.teacherId);
    if (!s || s !== schoolId) {
      throw new HttpError(403, "TENANT_MISMATCH", `teacherId ${ids.teacherId} is not in caller's school.`);
    }
  }

  if (ids.classId) {
    const s = await store.getClassSchool(ids.classId);
    if (!s || s !== schoolId) {
      throw new HttpError(403, "TENANT_MISMATCH", `classId ${ids.classId} is not in caller's school.`);
    }
  }

  if (ids.streamId) {
    const s = await store.getStreamSchool(ids.streamId);
    if (!s || s !== schoolId) {
      throw new HttpError(403, "TENANT_MISMATCH", `streamId ${ids.streamId} is not in caller's school.`);
    }
  }

  if (ids.subjectId) {
    const s = await store.getSubjectSchool(ids.subjectId);
    if (!s || s !== schoolId) {
      throw new HttpError(403, "TENANT_MISMATCH", `subjectId ${ids.subjectId} is not in caller's school.`);
    }
  }

  if (ids.studentId) {
    const ok = await store.isStudentInSchool(ids.studentId, schoolId);
    if (!ok) {
      throw new HttpError(
        403,
        "TENANT_MISMATCH",
        `studentId ${ids.studentId} is not enrolled in caller's school.`
      );
    }
  }

  for (const rid of ids.resourceIds ?? []) {
    const s = await store.getResourceSchool(rid);
    if (!s || s !== schoolId) {
      throw new HttpError(403, "TENANT_MISMATCH", `resourceId ${rid} is not in caller's school.`);
    }
  }

  if (teachingDraft && match.role_id === 'teacher' && ids.classId && ids.subjectId && store.canTeachClassSubject) {
    if (!callerEmployeeId || !await store.canTeachClassSubject(callerEmployeeId, schoolId, ids.classId, ids.subjectId)) {
      throw new HttpError(403, "TEACHING_ALLOCATION_REQUIRED", "This class and subject are not assigned to you.");
    }
  }

  // AI health: the school's principal or admin only.
  if (action === 'ai_health') {
    if (!roles.some((r) => r.school_id === schoolId && ['admin', 'principal'].includes(r.role_id))) {
      throw new HttpError(403, 'LEADERSHIP_ONLY', 'Only the principal or admin can check the AI set-up.');
    }
    return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
  }

  // Lesson notes (photo or voice): the lesson's own teacher or the school's principal or admin.
  if (action === 'read_lesson_notes' || action === 'transcribe_lesson_note') {
    const entryId = asString(payload.timetableEntryId);
    const entry = entryId && store.getTimetableEntry ? await store.getTimetableEntry(entryId) : null;
    if (!entry || entry.schoolId !== schoolId) throw new HttpError(403, 'TENANT_MISMATCH', 'This lesson is not in your school.');
    const leader = roles.some((r) => r.school_id === schoolId && ['admin', 'principal'].includes(r.role_id));
    if (!leader && (!callerEmployeeId || entry.teacherId !== callerEmployeeId)) {
      throw new HttpError(403, 'LESSON_NOT_YOURS', 'Only the teacher of this lesson, or school leadership, can add its notes.');
    }
    if (action === 'read_lesson_notes') {
      const pages = payload.pages;
      if (!Array.isArray(pages) || pages.length < 1 || pages.length > LESSON_NOTE_MAX_PAGES
        || pages.some((pg: unknown) => typeof pg !== 'string' || pg.length > TERM_PLAN_MAX_PAGE_CHARS
          || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(pg))) {
        throw new HttpError(400, 'INVALID_NOTE_PAGES', `Send 1 or ${LESSON_NOTE_MAX_PAGES} photos of your notes.`);
      }
    } else if (typeof payload.audio !== 'string' || payload.audio.length > LESSON_NOTE_MAX_AUDIO_CHARS || !AUDIO_DATA_URL.test(payload.audio)) {
      throw new HttpError(400, 'INVALID_AUDIO', 'Send one voice recording of up to three minutes.');
    }
    return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
  }

  // Check my plan: the plan's author (at any stage) or the school's principal or admin.
  if (action === 'check_term_plan') {
    const schemeId = asString(payload.schemeId);
    const scheme = schemeId && store.getScheme ? await store.getScheme(schemeId) : null;
    if (!scheme || scheme.schoolId !== schoolId) throw new HttpError(403, 'TENANT_MISMATCH', 'This term plan is not in your school.');
    const leader = roles.some((r) => r.school_id === schoolId && ['admin', 'principal'].includes(r.role_id));
    const author = Boolean(callerEmployeeId) && scheme.createdByEmployeeId === callerEmployeeId
      && roles.some((r) => r.school_id === schoolId && r.role_id === 'teacher');
    if (!leader && !author) throw new HttpError(403, 'TERM_PLAN_LOCKED', 'Only the teacher who wrote this plan, or school leadership, can check it.');
    return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
  }

  // Read my plan: only someone who may add units to this plan (its author while
  // it is a draft, or the school's principal or admin) may have it read.
  if (action === 'read_term_plan') {
    const schemeId = asString(payload.schemeId);
    const scheme = schemeId && store.getScheme ? await store.getScheme(schemeId) : null;
    if (!scheme || scheme.schoolId !== schoolId) throw new HttpError(403, 'TENANT_MISMATCH', 'This term plan is not in your school.');
    const leader = roles.some((r) => r.school_id === schoolId && ['admin', 'principal'].includes(r.role_id));
    const author = scheme.status === 'draft' && Boolean(callerEmployeeId) && scheme.createdByEmployeeId === callerEmployeeId
      && roles.some((r) => r.school_id === schoolId && r.role_id === 'teacher');
    if (!leader && !author) throw new HttpError(403, 'TERM_PLAN_LOCKED', 'Only the teacher who wrote this draft plan, or school leadership, can do this.');
    const pages = payload.pages;
    if (!Array.isArray(pages) || pages.length < 1 || pages.length > TERM_PLAN_MAX_PAGES
      || pages.some((pg: unknown) => typeof pg !== 'string' || pg.length > TERM_PLAN_MAX_PAGE_CHARS
        || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(pg))) {
      throw new HttpError(400, 'INVALID_PLAN_PAGES', `Send 1 to ${TERM_PLAN_MAX_PAGES} photos of the plan.`);
    }
    // Longer plans are sent in parts; firstPage numbers the pages in this part.
    if (payload.firstPage !== undefined && (!Number.isInteger(payload.firstPage) || payload.firstPage < 1 || payload.firstPage > 8)) {
      throw new HttpError(400, 'INVALID_PLAN_PAGES', 'The page number is not valid.');
    }
    return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
  }

  // Online quiz homework: a class and subject the caller teaches (or leadership), a topic,
  // difficulty and 1–20 questions. The class's year (3 and up) is checked with the class itself.
  if (action === 'generate_quiz') {
    if (!callerEmployeeId && !roles.some((r) => r.school_id === schoolId && ['admin', 'principal'].includes(r.role_id))) {
      throw new HttpError(403, 'STAFF_IDENTITY_REQUIRED', 'Your staff record is needed to prepare a quiz.');
    }
    if (!ids.classId || !ids.subjectId) throw new HttpError(400, 'QUIZ_CLASS_REQUIRED', 'Choose the class and subject first.');
    if (!asString(payload.topic) || payload.topic.length > 200
      || !['simple', 'standard', 'challenge'].includes(payload.difficulty)
      || !Number.isInteger(payload.questionCount) || payload.questionCount < 1 || payload.questionCount > 20
      || !['none', 'some'].includes(payload.trueFalse ?? 'none')) {
      throw new HttpError(400, 'INVALID_QUIZ', 'Choose a topic, difficulty and 1–20 questions.');
    }
    if ((payload.note !== undefined && (typeof payload.note !== 'string' || payload.note.length > 300))
      || (payload.objectiveId !== undefined && payload.objectiveId !== null && !asString(payload.objectiveId))
      || (payload.avoid !== undefined && (!Array.isArray(payload.avoid) || payload.avoid.length > 25
        || payload.avoid.some((a: unknown) => typeof a !== 'string' || a.length > 400)))) {
      throw new HttpError(400, 'INVALID_QUIZ_OPTIONS', 'Check the learning goal and the optional note.');
    }
    return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
  }

  // Teacher-entered topics are deliberately separate from official curriculum objectives.
  if (action === 'generate_worksheet') {
    if (!callerEmployeeId) throw new HttpError(403, 'STAFF_IDENTITY_REQUIRED', 'Your institutional staff identity is required to prepare a worksheet.');
    const levels = ['Kindergarten', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6'];
    if (!asString(payload.topic) || payload.topic.length > 200 || !levels.includes(payload.level)
      || !['simple', 'standard', 'challenge'].includes(payload.difficulty)
      || !Number.isInteger(payload.questionCount) || payload.questionCount < 1 || payload.questionCount > 20) {
      throw new HttpError(400, "INVALID_WORKSHEET", "Choose a topic, teaching level, difficulty and 1–20 questions.");
    }
    if (payload.subject !== undefined && (typeof payload.subject !== 'string' || payload.subject.length > 80)) {
      throw new HttpError(400, 'INVALID_WORKSHEET_SUBJECT', 'Keep the learning area within 80 characters.');
    }
    if (payload.level === 'Kindergarten') {
      throw new HttpError(400, 'WORKSHEET_AI_NOT_FOR_KINDERGARTEN', 'Kindergarten worksheets are uploaded or written by the teacher.');
    }
    const kinds = ['short', 'choices', 'fill', 'truefalse', 'match', 'label', 'draw'];
    const figureCount = payload.figureCount ?? 0;
    if (!Number.isInteger(figureCount) || figureCount < 0 || figureCount > payload.questionCount
      || (payload.questionKinds !== undefined && (!Array.isArray(payload.questionKinds) || payload.questionKinds.length < 1
        || payload.questionKinds.length > kinds.length || payload.questionKinds.some((k: unknown) => typeof k !== 'string' || !kinds.includes(k))))
      || [payload.note, payload.title, payload.objective].some((v, i) => v !== undefined && (typeof v !== 'string' || v.length > [300, 120, 400][i]))) {
      throw new HttpError(400, 'INVALID_WORKSHEET_OPTIONS', 'Check the number of pictures, the kinds of question and the optional notes.');
    }
    if (payload.level !== 'Kindergarten' && (!ids.classId || !ids.subjectId)) {
      throw new HttpError(400, 'WORKSHEET_CLASS_REQUIRED', 'Choose an allocated class and subject for Years 1–6 worksheets.');
    }
    if (ids.classId && store.classMatchesWorksheetLevel && !await store.classMatchesWorksheetLevel(schoolId, ids.classId, payload.level)) {
      throw new HttpError(400, 'WORKSHEET_LEVEL_MISMATCH', 'The teaching level does not match the selected class.');
    }
    return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
  }

  const code = extractObjectiveCode(action, payload);
  if (!code) {
    throw new HttpError(400, "MISSING_OBJECTIVE", "objectiveCode/curriculumObjective is required.");
  }
  const known = await store.objectiveExists(code);
  if (!known) {
    throw new HttpError(400, "UNKNOWN_OBJECTIVE", `Unknown curriculum objective code: "${code}".`);
  }
  if (teachingDraft && asString(payload.objectiveId)) {
    if (!ids.classId || !ids.subjectId || !store.objectiveMatchesTeachingContext
      || !await store.objectiveMatchesTeachingContext(schoolId, ids.classId, ids.subjectId, payload.objectiveId, code)) {
      throw new HttpError(400, 'OBJECTIVE_CONTEXT_MISMATCH', 'The learning objective does not match this class, subject and school curriculum.');
    }
  }

  return { schoolId, roleId: match.role_id, teacherId: callerEmployeeId };
}
