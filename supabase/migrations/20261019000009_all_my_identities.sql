-- Keep every identity of a signed-in person (review of PR #57, 19 October 2026).
-- 20261019000004 and 20261019000006 used single-row helpers (`my_person_id()`,
-- `current_employee_id_for_school()`, both LIMIT 1). If one sign-in is linked to more than one
-- person or staff record, only one of them was used, so a parent's other child links (or a staff
-- member's other record) disappeared. These rules now use every matching record, as the original
-- rules did, while staying fast (worked out once per query with SECURITY DEFINER lookups).

-- Every person record linked to the signed-in user.
CREATE OR REPLACE FUNCTION public.my_person_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id FROM public.people p WHERE p.auth_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_person_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_person_ids() TO authenticated;

-- Every staff record of the signed-in user.
CREATE OR REPLACE FUNCTION public.my_employee_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.id FROM public.employees e JOIN public.people p ON p.id = e.person_id WHERE p.auth_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_employee_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_employee_ids() TO authenticated;

-- Is this staff record the signed-in user's own, at this school?
CREATE OR REPLACE FUNCTION public.is_my_employee_at(p_employee_id UUID, p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees e JOIN public.people p ON p.id = e.person_id
    WHERE e.id = p_employee_id AND e.school_id = p_school_id AND p.auth_user_id = auth.uid())
$$;
REVOKE ALL ON FUNCTION public.is_my_employee_at(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_my_employee_at(UUID, UUID) TO authenticated;

-- A parent's own child links: every person record of theirs.
DROP POLICY IF EXISTS student_guardians_self_read ON public.student_guardians;
CREATE POLICY student_guardians_self_read ON public.student_guardians FOR SELECT TO authenticated
  USING (guardian_person_id IN (SELECT public.my_person_ids()));

-- Teacher notes (same rules as 20261019000004, with every staff record of the reader).
DROP POLICY IF EXISTS teacher_observations_visibility_read ON public.teacher_observations;
CREATE POLICY teacher_observations_visibility_read ON public.teacher_observations FOR SELECT TO authenticated
  USING (
    -- The teacher who wrote it.
    teacher_id IN (SELECT public.my_employee_ids())
    -- The school's admin or principal.
    OR public.is_school_staff_role(school_id, 'admin', 'principal')
    -- Other active teachers at the school, for notes shared with the academic team or parents.
    OR (visibility IN ('academic_team', 'parent_visible') AND EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.id IN (SELECT public.my_employee_ids()) AND e.school_id = teacher_observations.school_id
        AND e.status = 'active' AND e.is_teacher))
    -- The child's parent, while the child is at the school (in person or online).
    OR (visibility = 'parent_visible' AND (
      student_id IN (SELECT public.current_guardian_student_ids_for_school(teacher_observations.school_id))
      OR (student_id IN (SELECT public.my_child_student_ids()) AND EXISTS (
        SELECT 1 FROM public.online_enrolments oe
        WHERE oe.student_id = teacher_observations.student_id AND oe.school_id = teacher_observations.school_id
          AND oe.status = 'active'))))
  );

-- Staff clock-ins (same rules as 20261019000006, with any of the user's staff records at that school).
DROP POLICY IF EXISTS teacher_attendance_auth_read ON public.teacher_attendance;
CREATE POLICY teacher_attendance_auth_read ON public.teacher_attendance FOR SELECT TO authenticated
  USING (public.is_my_employee_at(employee_id, school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal', 'bursar'));

DROP POLICY IF EXISTS teacher_attendance_auth_insert ON public.teacher_attendance;
CREATE POLICY teacher_attendance_auth_insert ON public.teacher_attendance FOR INSERT TO authenticated
  WITH CHECK (public.is_my_employee_at(employee_id, school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal'));

DROP POLICY IF EXISTS teacher_attendance_auth_update ON public.teacher_attendance;
CREATE POLICY teacher_attendance_auth_update ON public.teacher_attendance FOR UPDATE TO authenticated
  USING (public.is_my_employee_at(employee_id, school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal'))
  WITH CHECK (public.is_my_employee_at(employee_id, school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal'));
