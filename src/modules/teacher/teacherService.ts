import { addDays, findUnrecordedLessons, LATE_RECORDING_DAYS } from './unrecordedLessonsService';
import { supabase } from '../../lib/supabase';
import type { StaffIdentity } from '../auth/staffIdentity';
import { fanOutAttendanceRecord } from '../notifications/notificationFanout';
import { TeacherTodayViewModel, TimetableEntry, ClassResponsibility, AttendanceSession, AttendanceAuditLog } from '../../types/domain';
import { toDayOfWeek, toHHMM, toLocalYYYYMMDD, deriveRecorderRole, selectActiveEntry } from './scheduleUtils';
import { INITIAL_TEACHER_SCHEDULE, INITIAL_STUDENT_ROSTER } from './fixtures/teacherFixtures';

const VERIF = ['verified_gps', 'verified_manual', 'flagged'] as const;
type VerificationMethod = (typeof VERIF)[number];

const toVerif = (v: unknown): VerificationMethod =>
  (VERIF as readonly string[]).includes(String(v))
    ? (v as VerificationMethod)
    : 'verified_manual';

const teacherTodayCache = new Map<string, { data: TeacherTodayViewModel; timestamp: number }>();

const teacherTodayInFlight = new Map<string, Promise<TeacherTodayViewModel>>();

/** Clear on sign-out/account change and after register/clock-in writes. */
export function clearTeacherTodayCache(): void {
  teacherTodayCache.clear();
  teacherTodayInFlight.clear();
}

async function readTeacherToday(teacherEmailOrId: string, date: string, schoolId?: string, staffIdentity?: StaffIdentity): Promise<TeacherTodayViewModel> {
    const isMockEnv = import.meta.env.MODE === 'test' && (
      !import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
      import.meta.env.VITE_SUPABASE_URL.includes('mock') || teacherEmailOrId.startsWith('teacher-')
    );
    if (isMockEnv && import.meta.env.MODE === 'test') {
      const schedule = [...INITIAL_TEACHER_SCHEDULE];
      return { teacherId: teacherEmailOrId, teacherName: 'Mrs. Sarah Namukasa', date, dayLabel: new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), clockInStatus: { isClockedIn: false }, classResponsibilities: [{ classId: '55555555-5555-5555-5555-555555555551', className: 'Stage 5 Blue', streamId: '66666666-6666-6666-6666-666666666661', streamName: 'Blue', studentCount: 24, classTeacherId: teacherEmailOrId, classTeacherName: 'Mrs. Sarah Namukasa', effectiveFrom: '2026-01-01', isCurrentUserClassTeacher: true }], schedule, activeClassIndex: 0, activeTimetableEntry: schedule[0], completedLessonIds: [], dailyEvents: [] };
    }
    if (!import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL.includes('placeholder')) throw new Error('The school database is not configured. Contact the school office.');

    const isUUID = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
    let employeeId = teacherEmailOrId;
    let teacherName = staffIdentity ? [staffIdentity.firstName, staffIdentity.lastName].filter(Boolean).join(' ') : '';
    if (staffIdentity && (staffIdentity.id !== teacherEmailOrId || staffIdentity.schoolId !== schoolId)) throw new Error('Staff identity does not match the selected school.');
    let resolvedSchool = schoolId;
    if (!isUUID(employeeId)) {
      const { data: person, error: personError } = await supabase.from('people').select('id, first_name, last_name').eq('email', teacherEmailOrId).maybeSingle();
      if (personError) throw personError;
      if (!person?.id) throw new Error('No staff record is linked to this account. Ask the school office to check it.');
      let employeeQuery = supabase.from('employees').select('id, school_id').eq('person_id', person.id);
      if (resolvedSchool) employeeQuery = employeeQuery.eq('school_id', resolvedSchool);
      const { data: employees, error: employeeError } = await employeeQuery.limit(2);
      if (employeeError) throw employeeError;
      if (!employees || employees.length !== 1) throw new Error('A unique staff assignment could not be found for this school.');
      employeeId = employees[0].id;
      resolvedSchool = resolvedSchool ?? employees[0].school_id;
      teacherName = [person.first_name, person.last_name].filter(Boolean).join(' ');
    }
    if (!resolvedSchool) {
      const { data: employee, error } = await supabase.from('employees').select('school_id, people(first_name, last_name)').eq('id', employeeId).maybeSingle();
      if (error) throw error;
      resolvedSchool = employee?.school_id;
      const person = Array.isArray(employee?.people) ? employee.people[0] : employee?.people;
      teacherName = [person?.first_name, person?.last_name].filter(Boolean).join(' ');
    }
    if (!resolvedSchool) throw new Error('No school is linked to this staff account. Sign in again or contact the school office.');

    const results = await Promise.all([
      supabase.from('class_teachers').select('id, class_id, stream_id, teacher_id, effective_from, effective_to, classes!inner(id, name, school_id), streams(id, name)').eq('teacher_id', employeeId).eq('classes.school_id', resolvedSchool).lte('effective_from', date),
      supabase.from('timetable_entries').select('id, timetable_id, class_id, stream_id, subject_id, teacher_id, room_name, day_of_week, start_time, end_time, created_at, timetables!inner(is_active, status, school_id, terms!inner(start_date, end_date, academic_years!inner(school_id))), subjects(id,name), classes(id,name), streams(id,name), teacher:employees!timetable_entries_teacher_id_fkey(id, people(first_name,last_name))').eq('timetables.is_active', true).eq('timetables.status', 'published').eq('timetables.school_id', resolvedSchool).eq('timetables.terms.academic_years.school_id', resolvedSchool).eq('teacher_id', employeeId).order('start_time'),
      supabase.from('teacher_attendance').select('clock_in, verification_status').eq('employee_id', employeeId).eq('school_id', resolvedSchool).eq('date', date).maybeSingle(),
      // The lesson's own day, not when it was saved: a late record of last week's lesson must not tick today's.
      supabase.from('lessons').select('timetable_entry_id, lesson_date').eq('teacher_id', employeeId).eq('school_id', resolvedSchool).gte('lesson_date', addDays(date, -LATE_RECORDING_DAYS)).lte('lesson_date', date),
      supabase.from('student_attendance_sessions')
        .select('id, class_id, stream_id, recorded_by_teacher_id, recorded_at, total_students, present_count, absent_count, late_count, excused_count, recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))')
        .eq('school_id', resolvedSchool).eq('date', date),
    ]);
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.error) throw new Error(`${['Class assignments', 'Published timetable', 'Staff attendance', 'Lesson records', 'Morning register status'][i]} could not be loaded: ${result.error.message}`);
    }
    const ctRows = ((results[0].data ?? []) as any[]).filter(ct => !ct.effective_to || String(ct.effective_to).slice(0, 10) > date);
    const allTimetableRows = (results[1].data ?? []) as any[];
    const one = (value: any) => Array.isArray(value) ? value[0] : value;
    const timetableRows = allTimetableRows.filter(row => {
      const term = one(one(row.timetables)?.terms);
      return Number(row.day_of_week) === toDayOfWeek(date) && term?.start_date && term?.end_date
        && term.start_date <= date && term.end_date >= date;
    });
    const classIds = [...new Set([...ctRows.map(c => String(c.class_id)), ...timetableRows.map(t => String(t.class_id))])];
    // Class ids are now known. Register status already ran in the first batch;
    // RLS limits that read and only the selected teacher's exact pairs are used.
    const enrolmentResult = classIds.length ? await supabase.from('student_enrolments')
      .select('student_id, class_id, stream_id, start_date, end_date')
      .eq('school_id', resolvedSchool).in('class_id', classIds) : null;
    if (enrolmentResult?.error) throw new Error(`Class roster counts could not be loaded: ${enrolmentResult.error.message}`);
    const enrolments = ((enrolmentResult?.data ?? []) as any[]).filter(e => (!e.start_date || String(e.start_date).slice(0, 10) <= date) && (!e.end_date || String(e.end_date).slice(0, 10) >= date));
    const sessions = new Map<string, any>();
    const ownPairs = new Set(ctRows.map(ct => `${ct.class_id}:${ct.stream_id ?? ''}`));
    for (const session of (results[4].data ?? []) as any[]) {
      const key = `${session.class_id}:${session.stream_id ?? ''}`;
      if (!ownPairs.has(key)) continue;
      if (sessions.has(key)) throw new Error('More than one morning register exists for this class and date.');
      sessions.set(key, session);
    }
    const countClass = (classId: string, streamId?: string | null) => new Set(enrolments.filter(e => e.class_id === classId && (streamId == null || e.stream_id === streamId)).map(e => e.student_id)).size;
    const responsibilities = ctRows.map(ct => {
      const cls = one(ct.classes); const stream = one(ct.streams);
      const session = sessions.get(`${ct.class_id}:${ct.stream_id ?? ''}`);
      const recorder = one(one(session?.recorder)?.people);
      return { classId: ct.class_id, className: [cls?.name ?? 'Class', stream?.name].filter(Boolean).join(' '), streamId: ct.stream_id ?? undefined, streamName: stream?.name, studentCount: countClass(ct.class_id, ct.stream_id), classTeacherId: ct.teacher_id, classTeacherName: teacherName, effectiveFrom: ct.effective_from, effectiveTo: ct.effective_to ?? undefined, isCurrentUserClassTeacher: ct.teacher_id === employeeId, todayDailyAttendance: session ? { sessionId: session.id, isRecorded: true, recordedAt: session.recorded_at ? new Date(session.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : undefined, recordedByTeacherId: session.recorded_by_teacher_id, recordedByTeacherName: [recorder?.first_name, recorder?.last_name].filter(Boolean).join(' ') || undefined, isRecordedByClassTeacher: session.recorded_by_teacher_id === ct.teacher_id, recordedByRole: deriveRecorderRole(session.recorded_by_teacher_id, ct.teacher_id, [employeeId]), totalStudents: Number(session.total_students), presentCount: Number(session.present_count), absentCount: Number(session.absent_count), lateCount: Number(session.late_count), excusedCount: Number(session.excused_count) } : undefined } as ClassResponsibility;
    });
    const schedule = timetableRows.filter(row => Number.isInteger(Number(row.day_of_week)) && Number(row.day_of_week) >= 1 && Number(row.day_of_week) <= 7).map(row => {
      const cls = one(row.classes); const stream = one(row.streams); const person = one(one(row.teacher)?.people);
      if (!teacherName) teacherName = [person?.first_name, person?.last_name].filter(Boolean).join(' ');
      return { id: row.id, timetableId: row.timetable_id, schoolId: resolvedSchool!, classId: row.class_id, className: [cls?.name ?? 'Class', stream?.name].filter(Boolean).join(' '), streamId: row.stream_id ?? undefined, streamName: stream?.name, subjectId: row.subject_id, subjectName: one(row.subjects)?.name ?? 'Lesson', teacherId: row.teacher_id, teacherName: [person?.first_name, person?.last_name].filter(Boolean).join(' ') || teacherName || 'Teacher', roomName: row.room_name ?? undefined, dayOfWeek: Number(row.day_of_week), startTime: toHHMM(row.start_time) ?? '', endTime: toHHMM(row.end_time) ?? '', studentCount: countClass(row.class_id, row.stream_id) } as TimetableEntry;
    }).filter(entry => Number.isInteger(entry.dayOfWeek) && entry.dayOfWeek >= 1 && entry.dayOfWeek <= 7).sort((a, b) => a.startTime.localeCompare(b.startTime));
    const now = new Date(); const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const activeIndex = selectActiveEntry(schedule, nowTime, date === toLocalYYYYMMDD(now));
    const clockRow = results[2].data;
    const clockAt = toHHMM(clockRow?.clock_in);
    const value: TeacherTodayViewModel = { teacherId: employeeId, teacherName: teacherName || 'Teacher', date, dayLabel: new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), clockInStatus: clockAt ? { isClockedIn: true, clockedInAt: clockAt, verificationMethod: toVerif(clockRow?.verification_status) } : { isClockedIn: false }, classResponsibilities: responsibilities, schedule, activeClassIndex: activeIndex, activeTimetableEntry: activeIndex < 0 ? undefined : schedule[activeIndex], unrecordedLessons: findUnrecordedLessons(allTimetableRows, results[3].data ?? [], date), completedLessonIds: [...new Set(((results[3].data ?? []) as any[]).filter(l => l.lesson_date === date).map(l => l.timetable_entry_id).filter(Boolean))] as string[], dailyEvents: [] };
    return value;
}

export const teacherService = {
  /**
   * Fetches the teacher's daily cockpit view model.
   * Connects to Supabase `class_teachers`, `student_attendance_sessions`, and `timetable_entries`.
   */
  async getTeacherToday(teacherEmailOrId: string, date: string, schoolId?: string, staffIdentity?: StaffIdentity): Promise<TeacherTodayViewModel> {
    const key = `${schoolId ?? ''}:${teacherEmailOrId}:${date}`;
    const cached = teacherTodayCache.get(key);
    if (cached && Date.now() - cached.timestamp < 15_000 && process.env.NODE_ENV !== 'test') return cached.data;
    const existing = teacherTodayInFlight.get(key);
    if (existing) return existing;
    const promise = readTeacherToday(teacherEmailOrId, date, schoolId, staffIdentity).then(data => {
      // A signed-out person's late response must not repopulate the cache.
      if (teacherTodayInFlight.get(key) === promise) teacherTodayCache.set(key, { data, timestamp: Date.now() });
      return data;
    }).finally(() => {
      if (teacherTodayInFlight.get(key) === promise) teacherTodayInFlight.delete(key);
    });
    teacherTodayInFlight.set(key, promise);
    return promise;
  },

  /**
   * Records Daily Class Attendance.
   * Preserves: school, class, stream, date, responsible Class Teacher, actual recorder.
   */
  async recordDailyAttendance(params: {
    schoolId: string;
    classId: string;
    streamId?: string;
    date: string;
    classTeacherId: string;
    recordedByTeacherId: string;
    records: Array<{ studentId: string; status: 'present' | 'absent' | 'late' | 'excused'; remarks?: string; correctionReason?: string }>;
    /** Each pupil's mark as the sender last saw it: the server refuses the save if the register changed since. */
    expectedMarks?: Record<string, 'present' | 'absent' | 'late' | 'excused'>;
  }): Promise<AttendanceSession> {
    const isUUID = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (!isUUID(params.schoolId) || !isUUID(params.classId) || (params.streamId && !isUUID(params.streamId))) throw new Error('A valid school and class are required.');
    if (!isUUID(params.recordedByTeacherId) || !isUUID(params.classTeacherId)) throw new Error('A valid staff identity is required to save the register.');
    if (!params.records.length) throw new Error('The register has no pupils. Reload the class roster.');
    if (new Set(params.records.map(r => r.studentId)).size !== params.records.length) throw new Error('The register contains duplicate pupils. Reload the roster.');
    if (params.records.some(r => !isUUID(r.studentId) || !['present', 'absent', 'late', 'excused'].includes(r.status))) throw new Error('A pupil or attendance status is invalid.');
    const { data: session, error } = await supabase.rpc('record_daily_class_attendance_atomic', {
      p_school_id: params.schoolId, p_class_id: params.classId, p_stream_id: params.streamId ?? null, p_date: params.date,
      p_class_teacher_id: params.classTeacherId, p_recorded_by_teacher_id: params.recordedByTeacherId,
      p_records: params.records.map(r => ({ student_id: r.studentId, status: r.status, ...(r.remarks !== undefined ? { remarks: r.remarks.trim() || null } : {}), correction_reason: r.correctionReason?.trim() || r.remarks?.trim() || null })),
      ...(params.expectedMarks ? { p_expected: params.expectedMarks } : {}),
    });
    if (error) throw new Error(`Register could not be saved: ${error.message}`);
    if (!session?.id || session.school_id !== params.schoolId || session.class_id !== params.classId || session.date !== params.date || session.recorded_by_teacher_id !== params.recordedByTeacherId || session.total_students !== params.records.length) {
      throw new Error('The server did not return a confirmed register. Reload before trying again.');
    }
    clearTeacherTodayCache();
    // Notifications run only after the whole register commits. Their failure cannot undo attendance.
    try {
      for (const row of params.records) {
        if (row.status === 'absent' || row.status === 'late') await fanOutAttendanceRecord({ schoolId: params.schoolId, studentId: row.studentId, sessionId: session.id, date: params.date, status: row.status });
      }
    } catch (err) { console.warn('Register saved, but notification delivery failed:', err); }
    return {
      id: session.id, schoolId: session.school_id, classId: session.class_id, streamId: session.stream_id ?? undefined,
      classTeacherId: session.class_teacher_id, recordedByTeacherId: session.recorded_by_teacher_id,
      isRecordedByClassTeacher: session.recorded_by_teacher_id === session.class_teacher_id,
      date: session.date, totalStudents: session.total_students, presentCount: session.present_count, absentCount: session.absent_count,
      lateCount: session.late_count, excusedCount: session.excused_count, createdAt: session.created_at, updatedAt: session.recorded_at,
    };
  },

  /**
   * Corrects a student attendance record with audit logging.
   */
  async correctStudentAttendance(params: {
    recordId: string;
    newStatus: 'present' | 'absent' | 'late' | 'excused';
    reason: string;
    correctedByTeacherId: string;
  }): Promise<void> {
    const { error } = await supabase
      .from('student_attendance_records')
      .update({
        status: params.newStatus,
        corrected_by: params.correctedByTeacherId,
        corrected_at: new Date().toISOString(),
        correction_reason: params.reason,
      })
      .eq('id', params.recordId);

    if (error) throw error;
  },

  /**
   * Fetches audit history for a daily attendance session.
   */
  async getDailyAttendanceAuditLogs(sessionId: string): Promise<AttendanceAuditLog[]> {
    const { data, error } = await supabase
      .from('student_attendance_audit_logs')
      .select('*')
      .eq('session_id', sessionId)
      .order('changed_at', { ascending: false });

    if (error) throw error;

    return (data || []).map((log: any) => ({
      id: log.id,
      attendanceRecordId: log.attendance_record_id,
      sessionId: log.session_id,
      studentId: log.student_id,
      previousStatus: log.previous_status,
      newStatus: log.new_status,
      changedByTeacherId: log.changed_by_teacher_id,
      changedAt: log.changed_at,
      reason: log.reason,
    }));
  },

  /**
   * Clock in teacher. Reads/writes the `teacher_attendance` table.
   * Fail closed (Trust Gate #1): real DB errors throw — never claim
   * "clocked in" when the row was not written. Test/mock envs only stub.
   */
  async clockIn(teacherId: string): Promise<{ isClockedIn: boolean; clockedInAt: string; verificationMethod: 'verified_gps' | 'verified_manual' | 'flagged' }> {
    clearTeacherTodayCache();
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const stub = () => ({
      isClockedIn: true,
      clockedInAt: timeStr,
      verificationMethod: 'verified_manual' as const,
    });

    const isMockEnv = !import.meta.env.VITE_SUPABASE_URL ||
      import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
      import.meta.env.VITE_SUPABASE_URL.includes('mock') ||
      teacherId.startsWith('teacher-') ||
      process.env.NODE_ENV === 'test';
    if (isMockEnv) return stub();

    const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

    try {
      // Resolve employeeId: UUID used directly, else match employees by id/email.
      // No match → stub (never attribute to another employee's row).
      let employeeId = teacherId;
      if (!isUUID(teacherId)) {
        const { data: empData } = await supabase
          .from('employees')
          .select('id, person_id, people(first_name, last_name, email)')
          .limit(5);
        const matched = (empData ?? []).find((e: any) => {
          const person = Array.isArray(e.people) ? e.people[0] : e.people;
          return e.id === teacherId || person?.email === teacherId;
        });
        if (!matched) {
          throw new Error('clockIn: no employee record for this account');
        }
        employeeId = matched.id;
      }
      // teacher_attendance.employee_id is a UUID FK — without a UUID we cannot persist.
      if (!isUUID(employeeId)) {
        throw new Error('clockIn: invalid employee id');
      }

      // Idempotent read-back: return today's existing row if present.
      const { data: existing, error: selectErr } = await supabase
        .from('teacher_attendance')
        .select('clock_in, verification_status')
        .eq('employee_id', employeeId)
        .eq('date', today)
        .maybeSingle();
      if (selectErr) throw selectErr;
      const existingAt = toHHMM((existing as any)?.clock_in);
      if (existing && existingAt) {
        return {
          isClockedIn: true,
          clockedInAt: existingAt,
          verificationMethod: toVerif((existing as any).verification_status),
        };
      }

      const { data: empRow, error: empErr } = await supabase
        .from('employees')
        .select('school_id')
        .eq('id', employeeId)
        .single();
      if (empErr || !empRow?.school_id) {
        throw new Error('clockIn: could not resolve school for employee');
      }
      const { data: inserted, error: insertErr } = await supabase
        .from('teacher_attendance')
        .insert({
          employee_id: employeeId,
          school_id: empRow.school_id,
          date: today,
          clock_in: timeStr,
          verification_status: 'verified_manual',
        })
        .select('clock_in, verification_status')
        .single();
      if (insertErr) throw insertErr;
      if (!inserted) {
        throw new Error('clockIn: attendance row was not written');
      }
      return {
        isClockedIn: true,
        clockedInAt: toHHMM((inserted as any).clock_in) ?? timeStr,
        verificationMethod: toVerif((inserted as any).verification_status),
      };
    } catch (err) {
      // Fail closed — never claim a clock-in that did not persist.
      throw err instanceof Error ? err : new Error('clockIn failed');
    }
  },

  /**
   * Fetches the enrolled student roster for a class/stream.
   */
  /**
   * The signed-in teacher's own week: every entry of the ACTIVE published
   * timetable assigned to them, Monday-Friday. Read-only — the master
   * timetable builder stays a leadership tool.
   */
  async getTeacherWeek(teacherEmailOrId: string, schoolId?: string, date = toLocalYYYYMMDD()): Promise<TimetableEntry[]> {
    if (!schoolId) throw new Error("No school selected. Sign in again to view your timetable.");
    const isMockEnv = !import.meta.env.VITE_SUPABASE_URL ||
      import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
      import.meta.env.VITE_SUPABASE_URL.includes('mock');

    if (isMockEnv && import.meta.env.MODE === 'test') return [...INITIAL_TEACHER_SCHEDULE];
    if (isMockEnv) throw new Error('The school database is not configured. Contact the school office.');

    // Resolve the employee exactly like getTeacherToday (email-based,
    // fail-closed — no hardcoded fallback ids).
    const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
    let teacherId = teacherEmailOrId;
    if (!isUUID(teacherId)) {
      const { data: personData, error: personError } = await supabase
        .from('people')
        .select('id')
        .eq('email', teacherEmailOrId)
        .maybeSingle();
      if (personError) throw personError;
      const personRow = Array.isArray(personData) ? personData[0] : personData;
      if (!personRow) throw new Error(`No staff record found for ${teacherEmailOrId}.`);
      const { data: empRow, error: empError } = await supabase
        .from('employees')
        .select('id')
        .eq('person_id', personRow.id)
        .eq('school_id', schoolId)
        .limit(2);
      if (empError) throw empError;
      const employee = Array.isArray(empRow) ? empRow[0] : empRow;
      if (!employee) throw new Error(`No employee record found for ${teacherEmailOrId}.`);
      teacherId = employee.id;
    }

    const { data, error } = await supabase
      .from('timetable_entries')
      .select('id, timetable_id, class_id, stream_id, subject_id, teacher_id, room_name, day_of_week, start_time, end_time, timetables!inner(is_active, status, school_id, terms!inner(start_date, end_date, academic_years!inner(school_id))), subjects(id,name), classes(id,name), streams(id,name), teacher:employees!timetable_entries_teacher_id_fkey(id, people(first_name,last_name))')
      .eq('timetables.is_active', true)
      .eq('timetables.school_id', schoolId)
      .eq('timetables.status', 'published')
      .lte('timetables.terms.start_date', date)
      .gte('timetables.terms.end_date', date)
      .eq('timetables.terms.academic_years.school_id', schoolId)
      .in('day_of_week', [1, 2, 3, 4, 5])
      .eq('teacher_id', teacherId)
      .order('day_of_week')
      .order('start_time');
    if (error) throw error;

    return ((data ?? []) as any[])
      .map((r) => {
        const dowNum = Number(r.day_of_week);
        if (!Number.isInteger(dowNum) || dowNum < 1 || dowNum > 5) return null;
        const subj = Array.isArray(r.subjects) ? r.subjects[0] : r.subjects;
        const cls = Array.isArray(r.classes) ? r.classes[0] : r.classes;
        const stm = Array.isArray(r.streams) ? r.streams[0] : r.streams;
        const tch = Array.isArray(r.teacher) ? r.teacher[0] : r.teacher;
        const person = tch ? (Array.isArray(tch.people) ? tch.people[0] : tch.people) : null;
        const tt = Array.isArray(r.timetables) ? r.timetables[0] : r.timetables;
        const streamName = stm?.name;
        const className = cls?.name ?? 'Class';
        return {
          id: r.id,
          timetableId: r.timetable_id,
          schoolId: tt?.school_id ?? schoolId,
          classId: r.class_id,
          className: streamName ? `${className} ${streamName}` : className,
          streamId: r.stream_id ?? undefined,
          streamName: streamName ?? undefined,
          subjectId: r.subject_id,
          subjectName: subj?.name ?? 'Lesson',
          teacherId: r.teacher_id,
          teacherName: person?.first_name
            ? `${person.first_name}${person.last_name ? ` ${person.last_name}` : ''}`
            : 'Teacher',
          roomName: r.room_name ?? undefined,
          dayOfWeek: dowNum,
          startTime: toHHMM(r.start_time) ?? '00:00',
          endTime: toHHMM(r.end_time) ?? '00:00',
        } as TimetableEntry;
      })
      .filter((e): e is TimetableEntry => e !== null)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  },

  /**
   * Roster for the daily register modal, pre-filled with the statuses already
   * recorded for `date` (D4: previously every child defaulted to 'present',
   * so reopening a recorded day contradicted the dashboard card).
   */
  /**
   * The morning register already saved for a class on a day, if any: who saved it, when, and each
   * pupil's mark. Used before sending a register kept on a phone, so a register the office already
   * took is shown to the teacher rather than overwritten.
   */
  async getSavedRegister(schoolId: string, classId: string, streamId: string | undefined, date: string): Promise<{
    sessionId: string; recordedByTeacherId: string | null; recordedByName: string | null; recordedAt: string | null;
    statuses: Record<string, 'present' | 'absent' | 'late' | 'excused'>;
  } | null> {
    let q = supabase.from('student_attendance_sessions')
      .select('id, recorded_by_teacher_id, recorded_at, recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(person:people(first_name, last_name))')
      .eq('school_id', schoolId).eq('class_id', classId).eq('date', date).is('timetable_entry_id', null).limit(1);
    q = streamId ? q.eq('stream_id', streamId) : q.is('stream_id', null);
    const { data, error } = await q;
    if (error) throw new Error(`The saved register could not be checked: ${error.message}`);
    const row = ((data ?? []) as any[])[0];
    if (!row) return null;
    const { data: recs, error: recErr } = await supabase.from('student_attendance_records').select('student_id, status').eq('session_id', row.id);
    if (recErr) throw new Error(`The saved register could not be checked: ${recErr.message}`);
    const rec = Array.isArray(row.recorder) ? row.recorder[0] : row.recorder;
    const person = Array.isArray(rec?.person) ? rec.person[0] : rec?.person;
    return {
      sessionId: row.id,
      recordedByTeacherId: row.recorded_by_teacher_id ?? null,
      recordedByName: person ? `${person.first_name} ${person.last_name}` : null,
      recordedAt: row.recorded_at ?? null,
      statuses: Object.fromEntries(((recs ?? []) as any[]).map((r) => [String(r.student_id), r.status])),
    };
  },

  async getClassStudents(
    classId: string,
    streamId: string | undefined,
    date?: string,
    schoolId?: string
  ): Promise<Array<{ id: string; admissionNumber: string; name: string; status: 'present' | 'absent' | 'late' | 'excused' }>> {
    const isMockEnv = !import.meta.env.VITE_SUPABASE_URL ||
      import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
      import.meta.env.VITE_SUPABASE_URL.includes('mock');

    if (isMockEnv && import.meta.env.MODE === 'test') {
      return [...INITIAL_STUDENT_ROSTER];
    }
    // Live: empty/error is empty/error — never invent a roster (Trust Gate #1).

    try {
      let query = supabase
        .from('student_enrolments')
        .select(`
          student_id, start_date, end_date,
          students!student_enrolments_student_id_fkey(
            id, admission_number,
            person:people!students_person_id_fkey(first_name, last_name)
          )
        `)
        .eq('class_id', classId);

      if (schoolId) query = query.eq('school_id', schoolId);

      if (streamId) {
        query = query.eq('stream_id', streamId);
      }

      const { data, error } = await query;
      if (error) throw error;
      if (!data || data.length === 0) {
        return [];
      }

      // Recorded statuses for this date, if a session exists.
      const recorded = new Map<string, 'present' | 'absent' | 'late' | 'excused'>();
      if (date) {
        let sessionQuery = supabase
          .from('student_attendance_sessions')
          .select('id')
          .eq('class_id', classId)
          .eq('date', date)
          .limit(1);
        if (streamId) sessionQuery = sessionQuery.eq('stream_id', streamId);
        else sessionQuery = sessionQuery.is('stream_id', null);
        if (schoolId) sessionQuery = sessionQuery.eq('school_id', schoolId);
        const { data: sessionRows, error: sessionError } = await sessionQuery;
        if (sessionError) throw sessionError;
        const sessionId = ((sessionRows ?? []) as any[])[0]?.id;
        if (sessionId) {
          const { data: recordRows, error: recErr } = await supabase
            .from('student_attendance_records')
            .select('student_id, status')
            .eq('session_id', sessionId);
          if (recErr) throw recErr;
          {
            for (const r of (recordRows ?? []) as any[]) {
              recorded.set(String(r.student_id), r.status);
            }
          }
        }
      }

      const selectedDate = date ?? toLocalYYYYMMDD();
      const pupils = data.filter((d: any) => (!d.start_date || String(d.start_date).slice(0, 10) <= selectedDate) && (!d.end_date || String(d.end_date).slice(0, 10) >= selectedDate)).map((d: any) => {
        const st = Array.isArray(d.students) ? d.students[0] : d.students;
        if (!st?.id || !st.person) throw new Error('The pupil roster is incomplete. Ask the school office to check it.');
        const p = Array.isArray(st.person) ? st.person[0] : st.person;
        return {
          id: st.id,
          admissionNumber: st.admission_number,
          name: `${p.first_name} ${p.last_name}`,
          status: recorded.get(String(st.id)) ?? ('present' as const),
        };
      });
      return [...new Map(pupils.map(pupil => [pupil.id, pupil])).values()];
    } catch (err) {
      throw err instanceof Error ? err : new Error(typeof err === 'object' && err !== null && 'message' in err ? String(err.message) : 'The class register could not be loaded.');
    }
  },
};

