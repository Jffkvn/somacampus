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
}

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
  const teachingDraft = ['generate_worksheet', 'generate_assignment', 'generate_assignment_draft'].includes(action);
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
