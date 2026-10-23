import { supabase } from '@/lib/supabase';

/** One item of the school's set-up: done, needs attention, or optional information. */
export interface SetupCheck {
  id: string;
  label: string;
  state: 'ok' | 'attention' | 'info';
  summary: string;
  /** Who or what is affected, by name. */
  items: string[];
  fix: string;
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
const nameOf = (p: { first_name?: string | null; last_name?: string | null } | null) => [p?.first_name, p?.last_name].filter(Boolean).join(' ') || 'Unnamed staff member';
const fail = (what: string, message: string): never => { throw new Error(`Could not check ${what}: ${message}`); };

/**
 * What a school still needs before teachers can use SomaCampus day to day: the
 * current term, a published timetable, classes with class teachers, and each
 * teacher's sign-in, subjects, classes and lessons. Read-only.
 */
export const setupStatusService = {
  async getStatus(schoolId: string): Promise<SetupCheck[]> {
    const checks: SetupCheck[] = [];
    const term = await supabase.from('terms').select('id, name, start_date, end_date, academic_years!inner(school_id)')
      .eq('academic_years.school_id', schoolId).eq('is_current', true).limit(1);
    if (term.error) fail('the current term', term.error.message);
    const current = term.data?.[0];
    checks.push(current
      ? { id: 'term', label: 'Current term', state: 'ok', summary: `${current.name} (${current.start_date} to ${current.end_date})`, items: [], fix: '' }
      : { id: 'term', label: 'Current term', state: 'attention', summary: 'No term is marked as current.', items: [], fix: 'Add the academic year and its terms, and mark the current term.' });

    const [timetables, classes, classTeachers, staff, official, allocations, entries, plans, maps, subjects] = await Promise.all([
      supabase.from('timetables').select('id, term_id, status, is_active').eq('school_id', schoolId),
      supabase.from('classes').select('id, name, stage_level').eq('school_id', schoolId).is('archived_at', null).order('name'),
      supabase.from('class_teachers').select('class_id, effective_to').eq('school_id', schoolId),
      supabase.from('employees').select('id, is_teacher, status, teaching_level, people(first_name, last_name, auth_user_id)').eq('school_id', schoolId).eq('is_teacher', true),
      supabase.from('teacher_official_subjects').select('teacher_id, revoked_at').eq('school_id', schoolId),
      supabase.from('teaching_allocations').select('teacher_id, class_id, subject_id, status').eq('school_id', schoolId).in('status', ['approved', 'active']),
      supabase.from('timetable_entries').select('teacher_id, timetables!inner(school_id, status, is_active)').eq('timetables.school_id', schoolId).eq('timetables.status', 'published'),
      current ? supabase.from('schemes_of_work').select('class_id, subject_id').eq('school_id', schoolId).eq('term_id', current.id).neq('status', 'archived') : Promise.resolve({ data: [], error: null }),
      supabase.from('school_curriculum_subject_maps').select('subject_id').eq('school_id', schoolId),
      supabase.from('subjects').select('id, name').eq('school_id', schoolId).order('name'),
    ]);
    for (const [what, r] of [['timetables', timetables], ['classes', classes], ['class teachers', classTeachers], ['staff', staff],
      ['official subjects', official], ['teaching assignments', allocations], ['timetable lessons', entries], ['term plans', plans], ['curriculum links', maps], ['subjects', subjects]] as const) {
      if (r.error) fail(what, r.error.message);
    }

    const live = (timetables.data ?? []).filter((t) => t.status === 'published' && t.is_active !== false && (!current || t.term_id === current.id));
    checks.push(live.length
      ? { id: 'timetable', label: 'Timetable', state: 'ok', summary: 'A timetable is published for the current term.', items: [], fix: '' }
      : { id: 'timetable', label: 'Timetable', state: 'attention', summary: 'No timetable is published for the current term.', items: [], fix: 'Build the timetable for the term and publish it.' });

    const classRows = classes.data ?? [];
    const withTeacher = new Set((classTeachers.data ?? []).filter((c) => !c.effective_to).map((c) => c.class_id));
    const noClassTeacher = classRows.filter((c) => !withTeacher.has(c.id)).map((c) => c.name);
    checks.push(!classRows.length
      ? { id: 'classes', label: 'Classes', state: 'attention', summary: 'No classes have been added.', items: [], fix: 'Add the classes, with their year level.' }
      : { id: 'classes', label: 'Classes', state: noClassTeacher.length ? 'attention' : 'ok',
          summary: noClassTeacher.length ? `${noClassTeacher.length} of ${classRows.length} classes have no class teacher.` : `${classRows.length} classes, each with a class teacher.`,
          items: noClassTeacher, fix: 'Assign a class teacher to each class (they take the morning register).' });

    const teachers = (staff.data ?? []).filter((e: any) => (e.status ?? 'active') === 'active');
    const officialSet = new Set((official.data ?? []).filter((o) => !o.revoked_at).map((o) => o.teacher_id));
    const allocated = new Set((allocations.data ?? []).map((a) => a.teacher_id));
    const timetabled = new Set((entries.data ?? []).filter((e: any) => one(e.timetables)?.is_active !== false).map((e) => e.teacher_id));
    const teacherCheck = (id: string, label: string, ok: (t: any) => boolean, fix: string): SetupCheck => {
      const missing = teachers.filter((t) => !ok(t)).map((t: any) => nameOf(one(t.people)));
      return { id, label, state: missing.length ? 'attention' : 'ok',
        summary: missing.length ? `${missing.length} of ${teachers.length} teachers.` : `None. All ${teachers.length} teachers are set up.`, items: missing, fix };
    };
    if (!teachers.length) {
      checks.push({ id: 'teachers', label: 'Teachers', state: 'attention', summary: 'No teachers have been added.', items: [], fix: 'Add teachers through Hire staff, choosing Kindergarten or Primary.' });
    } else {
      // Sign-in roles are private to each user, so the check is whether a sign-in account exists.
      checks.push(teacherCheck('teacher-signin', 'Teachers who cannot sign in yet', (t) => Boolean(one(t.people)?.auth_user_id),
        'Open their staff record and click Create sign-in.'));
      checks.push(teacherCheck('teacher-level', 'Teachers without a teaching level', (t) => Boolean(t.teaching_level), 'Set Kindergarten or Primary on their staff record.'));
      checks.push(teacherCheck('teacher-subjects', 'Teachers without official subjects', (t) => officialSet.has(t.id), 'Record the subjects each teacher is appointed to teach.'));
      checks.push(teacherCheck('teacher-classes', 'Teachers with no classes assigned', (t) => allocated.has(t.id), 'Assign each teacher their classes and subjects (after their official subjects).'));
      checks.push(teacherCheck('teacher-timetable', 'Teachers with no lessons on the timetable', (t) => timetabled.has(t.id), 'Put their lessons on the published timetable.'));
    }

    if (current) {
      const pairs = new Map<string, { classId: string; subjectId: string }>();
      for (const a of allocations.data ?? []) pairs.set(`${a.class_id}:${a.subject_id}`, { classId: a.class_id, subjectId: a.subject_id });
      const planned = new Set((plans.data ?? []).map((p) => `${p.class_id}:${p.subject_id}`));
      const className = new Map(classRows.map((c) => [c.id, c.name]));
      const subjectName = new Map((subjects.data ?? []).map((s) => [s.id, s.name]));
      const missing = [...pairs.entries()].filter(([k]) => !planned.has(k)).map(([, p]) => `${className.get(p.classId) ?? 'Class'} · ${subjectName.get(p.subjectId) ?? 'Subject'}`).sort();
      checks.push({ id: 'plans', label: 'Term plans this term', state: missing.length ? 'attention' : 'ok',
        summary: pairs.size ? (missing.length ? `${missing.length} of ${pairs.size} classes and subjects have no term plan.` : `All ${pairs.size} classes and subjects have a term plan.`) : 'No classes and subjects are assigned yet.',
        items: missing, fix: 'Teachers write their term plan in Term Planning; leadership approves it.' });
    }

    const linked = new Set((maps.data ?? []).map((m) => m.subject_id));
    const unlinked = (subjects.data ?? []).filter((s) => !linked.has(s.id)).map((s) => s.name);
    checks.push({ id: 'curriculum', label: 'Official curriculum (optional)', state: 'info',
      summary: unlinked.length ? `${unlinked.length} subject${unlinked.length === 1 ? ' is' : 's are'} not linked to an official curriculum. Teachers can still plan and record lessons by unit.` : 'Every subject is linked to its official curriculum.',
      items: unlinked, fix: 'Only needed for subjects whose official framework the school wants to check plans against.' });
    return checks;
  },
};
