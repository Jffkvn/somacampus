-- Notes on pupils (teacher_observations) were writable by any teacher or leader
-- of ANY school: the role check did not compare the school. A note can now be
-- written only by the signed-in teacher, under their own staff record, at their
-- own school, for a pupil enrolled there and a class of that school. The
-- school's principal or admin may correct notes in their own school.

CREATE OR REPLACE FUNCTION public.can_write_teacher_observation(
  p_teacher_id UUID, p_school_id UUID, p_student_id UUID, p_class_id UUID
) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.people p ON p.id = e.person_id
      JOIN public.user_roles ur ON ur.user_id = p.auth_user_id AND ur.school_id = e.school_id
      WHERE p.auth_user_id = auth.uid() AND e.id = p_teacher_id AND e.school_id = p_school_id
        AND ur.role_id IN ('admin', 'principal', 'teacher'))
    AND EXISTS (SELECT 1 FROM public.student_enrolments se WHERE se.student_id = p_student_id AND se.school_id = p_school_id)
    AND (p_class_id IS NULL OR EXISTS (SELECT 1 FROM public.classes c WHERE c.id = p_class_id AND c.school_id = p_school_id));
$$;
REVOKE ALL ON FUNCTION public.can_write_teacher_observation(UUID, UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_teacher_observation(UUID, UUID, UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS teacher_observations_auth_insert ON public.teacher_observations;
CREATE POLICY teacher_observations_auth_insert ON public.teacher_observations
  FOR INSERT TO authenticated
  WITH CHECK (public.can_write_teacher_observation(teacher_id, school_id, student_id, class_id));

DROP POLICY IF EXISTS teacher_observations_auth_update ON public.teacher_observations;
CREATE POLICY teacher_observations_auth_update ON public.teacher_observations
  FOR UPDATE TO authenticated
  USING (public.can_write_teacher_observation(teacher_id, school_id, student_id, class_id)
    OR public.is_school_academic_manager(school_id))
  WITH CHECK (public.can_write_teacher_observation(teacher_id, school_id, student_id, class_id)
    OR public.is_school_academic_manager(school_id));

-- Notes are kept, never deleted.
REVOKE DELETE, TRUNCATE ON public.teacher_observations FROM authenticated;

NOTIFY pgrst, 'reload schema';
