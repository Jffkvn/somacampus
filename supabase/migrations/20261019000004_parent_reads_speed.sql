-- Parent pages were slow (owner demo check, 18 October 2026): reading a parent's own child links
-- took about 4.5 s and teacher notes about 5 s, because each policy looked the parent up in
-- `people`, whose own row checks run for every row. Same rules, worked out once per query with
-- the existing SECURITY DEFINER helpers my_person_id(), my_child_student_ids() and
-- current_guardian_student_ids_for_school().
--
-- One tightening: school leaders read teacher notes for their own school only (the old rule let an
-- admin or principal of any school read every school's notes).

DROP POLICY IF EXISTS student_guardians_self_read ON public.student_guardians;
CREATE POLICY student_guardians_self_read ON public.student_guardians FOR SELECT TO authenticated
  USING (guardian_person_id = (SELECT public.my_person_id()));

DROP POLICY IF EXISTS teacher_observations_visibility_read ON public.teacher_observations;
CREATE POLICY teacher_observations_visibility_read ON public.teacher_observations FOR SELECT TO authenticated
  USING (
    -- The teacher who wrote it.
    teacher_id IN (SELECT e.id FROM public.employees e WHERE e.person_id = (SELECT public.my_person_id()))
    -- The school's admin or principal.
    OR public.is_school_staff_role(school_id, 'admin', 'principal')
    -- Other active teachers at the school, for notes shared with the academic team or parents.
    OR (visibility IN ('academic_team', 'parent_visible') AND EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.person_id = (SELECT public.my_person_id()) AND e.school_id = teacher_observations.school_id
        AND e.status = 'active' AND e.is_teacher))
    -- The child's parent, while the child is at the school (in person or online).
    OR (visibility = 'parent_visible' AND (
      student_id IN (SELECT public.current_guardian_student_ids_for_school(teacher_observations.school_id))
      OR (student_id IN (SELECT public.my_child_student_ids()) AND EXISTS (
        SELECT 1 FROM public.online_enrolments oe
        WHERE oe.student_id = teacher_observations.student_id AND oe.school_id = teacher_observations.school_id
          AND oe.status = 'active'))))
  );
