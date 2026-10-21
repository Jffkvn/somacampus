-- Teacher read speed only. OWNER APPLIES; not applied by the implementing agent.
-- Keep this file transaction-neutral: the proof includes it inside BEGIN/ROLLBACK.
-- Sets below are caller-bound, not parameterised by a user supplied auth identity.

CREATE OR REPLACE FUNCTION public.my_readable_person_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  -- Preserve the existing family helper exactly, including its existing identity
  -- semantics. Do not turn this performance migration into an access redesign.
  SELECT unnest(public.my_family_person_ids())
  UNION
  SELECT e.person_id FROM public.employees e
  WHERE e.school_id IN (
    SELECT ur.school_id FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role_id IN ('admin', 'principal', 'teacher', 'bursar')
  )
  UNION
  SELECT s.person_id FROM public.student_enrolments se
  JOIN public.students s ON s.id = se.student_id
  WHERE se.status = 'active' AND se.school_id IN (
    SELECT ur.school_id FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role_id IN ('admin', 'principal', 'teacher', 'bursar')
  )
$$;
REVOKE ALL ON FUNCTION public.my_readable_person_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_readable_person_ids() TO authenticated;

-- is_staff_in_school = any employment at this school (no status/teacher flag).
-- is_leadership_in_school also permits bursars without an employee record.
CREATE OR REPLACE FUNCTION public.my_allocation_read_school_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.school_id FROM public.employees e
  JOIN public.people p ON p.id = e.person_id WHERE p.auth_user_id = auth.uid()
  UNION
  SELECT ur.school_id FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.role_id IN ('admin', 'principal', 'bursar')
$$;
REVOKE ALL ON FUNCTION public.my_allocation_read_school_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_allocation_read_school_ids() TO authenticated;

-- Same predicate as is_school_academic_manager; bursar is deliberately excluded.
CREATE OR REPLACE FUNCTION public.my_academic_school_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT ur.school_id FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.role_id IN ('admin', 'principal')
$$;
REVOKE ALL ON FUNCTION public.my_academic_school_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_academic_school_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_managed_timetable_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT tt.id FROM public.timetables tt
  WHERE tt.school_id IN (SELECT public.my_academic_school_ids())
$$;
REVOKE ALL ON FUNCTION public.my_managed_timetable_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_managed_timetable_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_teacher_timetable_pairs()
RETURNS TABLE(timetable_id UUID, teacher_id UUID)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  -- Same EXISTS as can_read_school_timetable: the teacher must actually have an
  -- entry in this active, published timetable at their employment's school.
  -- Keep every matching person/employment; do not use a LIMIT 1 identity helper.
  SELECT DISTINCT tt.id, e.id FROM public.timetables tt
  JOIN public.timetable_entries te ON te.timetable_id = tt.id
  JOIN public.employees e ON e.id = te.teacher_id AND e.school_id = tt.school_id
  JOIN public.people p ON p.id = e.person_id
  JOIN public.user_roles ur ON ur.user_id = p.auth_user_id AND ur.school_id = tt.school_id
  WHERE p.auth_user_id = auth.uid() AND ur.role_id = 'teacher'
    AND tt.is_active AND tt.status = 'published'
$$;
REVOKE ALL ON FUNCTION public.my_teacher_timetable_pairs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_teacher_timetable_pairs() TO authenticated;

DROP POLICY IF EXISTS people_self_or_family ON public.people;
DROP POLICY IF EXISTS people_staff_read ON public.people;
DROP POLICY IF EXISTS people_readable_ids ON public.people;
CREATE POLICY people_readable_ids ON public.people FOR SELECT TO authenticated
  USING (id IN (SELECT public.my_readable_person_ids()));

ALTER POLICY teaching_allocations_read ON public.teaching_allocations
  USING (school_id IN (SELECT public.my_allocation_read_school_ids()));
-- This FOR ALL policy also participates in SELECT. Preserve both its USING and
-- WITH CHECK predicates (admin/principal, as hardened on 13 October) while
-- avoiding a second per-row function during reads. No write grant is added.
ALTER POLICY teaching_allocations_write ON public.teaching_allocations
  USING (school_id IN (SELECT public.my_academic_school_ids()))
  WITH CHECK (school_id IN (SELECT public.my_academic_school_ids()));

ALTER POLICY timetables_auth_read ON public.timetables
  USING (id IN (SELECT public.my_managed_timetable_ids())
    OR id IN (SELECT timetable_id FROM public.my_teacher_timetable_pairs()));
ALTER POLICY timetable_entries_auth_read ON public.timetable_entries
  USING (timetable_id IN (SELECT public.my_managed_timetable_ids())
    OR (timetable_id, teacher_id) IN (SELECT * FROM public.my_teacher_timetable_pairs()));

-- All other policies, RPCs, triggers and privileges are retained. In particular,
-- can_read_school_timetable remains available to its existing callers.
