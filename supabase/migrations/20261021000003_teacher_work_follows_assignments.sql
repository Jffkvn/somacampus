-- A teacher's work follows the one list of who teaches what (plan: docs/plans/2026-10-20-teacher-setup-journey.md, step 4).
-- The list is teaching_allocations: approved, in date, chosen on the stream page.
-- * Quizzes, homework, lesson records and exam marks: a teacher may only set or record them for a
--   subject and stream they teach now. Work for a whole class with streams needs every stream.
-- * The principal and office keep school-wide rights.
-- Fixes on the way: a quiz for one stream failed with "column school_id does not exist" (streams has
-- no school_id); homework was allowed for any class in a subject on the teacher's profile; any
-- teacher could create exam sittings and enter marks for any class; any admin role anywhere could
-- write lessons in any school.

-- 1. "I teach this subject here now."
CREATE OR REPLACE FUNCTION public.i_teach(
  p_school_id UUID,
  p_class_id UUID,
  p_stream_id UUID,
  p_subject_id UUID,
  p_on DATE DEFAULT CURRENT_DATE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_employee UUID;
  v_on DATE := COALESCE(p_on, CURRENT_DATE);
BEGIN
  IF auth.uid() IS NULL OR p_class_id IS NULL OR p_subject_id IS NULL THEN
    RETURN FALSE;
  END IF;
  v_employee := public.current_employee_id_for_school(p_school_id);
  IF v_employee IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_stream_id IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1 FROM public.teaching_allocations ta
      WHERE ta.school_id = p_school_id AND ta.teacher_id = v_employee
        AND ta.class_id = p_class_id AND ta.subject_id = p_subject_id
        AND (ta.stream_id = p_stream_id OR ta.stream_id IS NULL)
        AND ta.status = 'approved'
        AND ta.effective_from <= v_on AND (ta.effective_to IS NULL OR ta.effective_to >= v_on));
  END IF;

  -- Whole class: a class without streams needs the class; a class with streams needs every stream.
  IF NOT EXISTS (SELECT 1 FROM public.streams s WHERE s.class_id = p_class_id) THEN
    RETURN EXISTS (
      SELECT 1 FROM public.teaching_allocations ta
      WHERE ta.school_id = p_school_id AND ta.teacher_id = v_employee
        AND ta.class_id = p_class_id AND ta.subject_id = p_subject_id
        AND ta.status = 'approved'
        AND ta.effective_from <= v_on AND (ta.effective_to IS NULL OR ta.effective_to >= v_on));
  END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.streams s
    WHERE s.class_id = p_class_id
      AND NOT EXISTS (
        SELECT 1 FROM public.teaching_allocations ta
        WHERE ta.school_id = p_school_id AND ta.teacher_id = v_employee
          AND ta.class_id = p_class_id AND ta.subject_id = p_subject_id
          AND (ta.stream_id = s.id OR ta.stream_id IS NULL)
          AND ta.status = 'approved'
          AND ta.effective_from <= v_on AND (ta.effective_to IS NULL OR ta.effective_to >= v_on)));
END;
$$;

REVOKE ALL ON FUNCTION public.i_teach(UUID, UUID, UUID, UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_teach(UUID, UUID, UUID, UUID, DATE) TO authenticated;

-- 2. Quizzes.
CREATE OR REPLACE FUNCTION public.is_teacher_authorized_for_quiz_context(p_school_id uuid, p_class_id uuid, p_subject_id uuid, p_stream_id uuid, p_online_offering_id uuid, p_teaching_sequence_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_employee_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  -- A quiz is either for a class or for an online offering, never both.
  IF (p_class_id IS NOT NULL OR p_subject_id IS NOT NULL OR p_stream_id IS NOT NULL)
     AND p_online_offering_id IS NOT NULL THEN
    RETURN FALSE;
  END IF;
  IF p_class_id IS NULL AND p_online_offering_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Everything named must belong to this school.
  IF p_class_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.classes WHERE id = p_class_id AND school_id = p_school_id
  ) THEN
    RETURN FALSE;
  END IF;
  IF p_subject_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.subjects WHERE id = p_subject_id AND school_id = p_school_id
  ) THEN
    RETURN FALSE;
  END IF;
  IF p_online_offering_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.online_offerings WHERE id = p_online_offering_id AND school_id = p_school_id
  ) THEN
    RETURN FALSE;
  END IF;
  -- Streams carry no school_id; the class (checked above) ties them to the school.
  IF p_stream_id IS NOT NULL AND (p_class_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.streams WHERE id = p_stream_id AND class_id = p_class_id
  )) THEN
    RETURN FALSE;
  END IF;
  IF p_teaching_sequence_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.teaching_sequences ts
    JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
    JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
    WHERE ts.id = p_teaching_sequence_id
      AND sow.school_id = p_school_id
      AND (p_class_id IS NULL OR sow.class_id = p_class_id)
      AND (p_subject_id IS NULL OR sow.subject_id = p_subject_id)
  ) THEN
    RETURN FALSE;
  END IF;

  IF public.is_school_staff_role(p_school_id, 'admin', 'principal') THEN
    RETURN TRUE;
  END IF;
  IF NOT public.is_school_staff_role(p_school_id, 'teacher') THEN
    RETURN FALSE;
  END IF;

  IF p_class_id IS NOT NULL AND p_subject_id IS NOT NULL THEN
    RETURN public.i_teach(p_school_id, p_class_id, p_stream_id, p_subject_id, CURRENT_DATE);
  END IF;

  IF p_online_offering_id IS NOT NULL THEN
    v_employee_id := public.current_employee_id_for_school(p_school_id);
    RETURN v_employee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.online_offerings oo
      WHERE oo.id = p_online_offering_id AND oo.school_id = p_school_id
        AND (
          EXISTS (
            SELECT 1 FROM public.online_teaching_assignments ota
            JOIN public.online_teacher_engagements ote ON ote.id = ota.engagement_id
            WHERE ota.offering_id = oo.id AND ote.employee_id = v_employee_id
              AND ota.status = 'active' AND ote.status = 'active')
          OR EXISTS (
            SELECT 1 FROM public.online_sessions os
            WHERE os.offering_id = oo.id AND os.teacher_id = v_employee_id)
        ));
  END IF;

  RETURN FALSE;
END;
$function$;

-- 3. Homework (both versions the policies call).
CREATE OR REPLACE FUNCTION public.is_authorised_assignment_creator(p_school_id uuid, p_class_id uuid, p_stream_id uuid, p_subject_id uuid, p_assigned_date date, p_online_session_id uuid DEFAULT NULL::uuid, p_online_offering_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_employee_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  IF public.is_school_staff_role(p_school_id, 'admin', 'principal') THEN
    RETURN true;
  END IF;
  v_employee_id := public.current_employee_id_for_school(p_school_id);
  IF v_employee_id IS NULL THEN
    RETURN false;
  END IF;

  -- Online lessons: the session's teacher, or a teacher of the offering.
  IF p_online_session_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.online_sessions s
    WHERE s.id = p_online_session_id AND s.school_id = p_school_id AND s.teacher_id = v_employee_id
  ) THEN
    RETURN true;
  END IF;
  IF p_online_session_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.online_sessions os
    JOIN public.online_teaching_assignments ota ON ota.offering_id = os.offering_id
    JOIN public.online_teacher_engagements ote ON ote.id = ota.engagement_id
    WHERE os.id = p_online_session_id AND os.school_id = p_school_id
      AND ote.employee_id = v_employee_id AND ote.status = 'active' AND ota.status = 'active'
  ) THEN
    RETURN true;
  END IF;
  IF p_online_offering_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.online_teaching_assignments ta
    JOIN public.online_teacher_engagements te ON te.id = ta.engagement_id
    WHERE ta.offering_id = p_online_offering_id AND te.school_id = p_school_id
      AND te.employee_id = v_employee_id AND te.status = 'active' AND ta.status = 'active'
  ) THEN
    RETURN true;
  END IF;

  -- Classroom homework: the subject and stream they teach.
  RETURN public.i_teach(p_school_id, p_class_id, p_stream_id, p_subject_id, COALESCE(p_assigned_date, CURRENT_DATE));
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_authorised_assignment_creator(p_school_id uuid, p_class_id uuid, p_stream_id uuid, p_subject_id uuid, p_assigned_date date, p_online_session_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.is_authorised_assignment_creator(p_school_id, p_class_id, p_stream_id, p_subject_id, p_assigned_date, p_online_session_id, NULL::uuid);
$function$;

-- 4. Exam sittings and marks: everyone on the staff can read; teachers write only for what they teach.
-- A sitting is for a whole class; a teacher of the subject in any of its streams may set it up.
-- A mark is for one pupil; the teacher must teach that pupil's stream.
CREATE OR REPLACE FUNCTION public.i_teach_any_stream(p_school_id UUID, p_class_id UUID, p_subject_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teaching_allocations ta
    WHERE ta.school_id = p_school_id AND ta.teacher_id = public.current_employee_id_for_school(p_school_id)
      AND ta.class_id = p_class_id AND ta.subject_id = p_subject_id AND ta.status = 'approved'
      AND ta.effective_from <= CURRENT_DATE AND (ta.effective_to IS NULL OR ta.effective_to >= CURRENT_DATE));
$$;
REVOKE ALL ON FUNCTION public.i_teach_any_stream(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_teach_any_stream(UUID, UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.i_may_mark(p_sitting_id UUID, p_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_sittings es
    WHERE es.id = p_sitting_id
      AND (
        public.is_school_staff_role(es.school_id, 'admin', 'principal')
        OR EXISTS (
          SELECT 1 FROM public.student_enrolments en
          WHERE en.student_id = p_student_id AND en.class_id = es.class_id AND en.status = 'active'
            AND public.i_teach(es.school_id, es.class_id, en.stream_id, es.subject_id, CURRENT_DATE))));
$$;
REVOKE ALL ON FUNCTION public.i_may_mark(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_may_mark(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS exam_sittings_staff ON public.exam_sittings;
DROP POLICY IF EXISTS exam_sittings_staff_read ON public.exam_sittings;
DROP POLICY IF EXISTS exam_sittings_write ON public.exam_sittings;
CREATE POLICY exam_sittings_staff_read ON public.exam_sittings
  FOR SELECT TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher'));
CREATE POLICY exam_sittings_write ON public.exam_sittings
  FOR ALL TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal')
         OR (public.is_school_staff_role(school_id, 'teacher') AND public.i_teach_any_stream(school_id, class_id, subject_id)))
  WITH CHECK (public.is_school_staff_role(school_id, 'admin', 'principal')
              OR (public.is_school_staff_role(school_id, 'teacher') AND public.i_teach_any_stream(school_id, class_id, subject_id)));

DROP POLICY IF EXISTS exam_marks_staff ON public.exam_marks;
DROP POLICY IF EXISTS exam_marks_staff_read ON public.exam_marks;
DROP POLICY IF EXISTS exam_marks_write ON public.exam_marks;
CREATE POLICY exam_marks_staff_read ON public.exam_marks
  FOR SELECT TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher'));
CREATE POLICY exam_marks_write ON public.exam_marks
  FOR ALL TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher') AND public.i_may_mark(sitting_id, student_id))
  WITH CHECK (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher') AND public.i_may_mark(sitting_id, student_id));

-- 5. Lesson records: the principal or office of this school, or the teacher of that subject and stream.
DROP POLICY IF EXISTS lessons_insert_policy ON public.lessons;
DROP POLICY IF EXISTS lessons_auth_update ON public.lessons;
CREATE POLICY lessons_insert_policy ON public.lessons
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_school_staff_role(school_id, 'admin', 'principal')
    OR (teacher_id = public.current_employee_id_for_school(school_id)
        AND public.i_teach(school_id, class_id, stream_id, subject_id, COALESCE(lesson_date, CURRENT_DATE))));
CREATE POLICY lessons_auth_update ON public.lessons
  FOR UPDATE TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal')
         OR teacher_id = public.current_employee_id_for_school(school_id))
  WITH CHECK (
    public.is_school_staff_role(school_id, 'admin', 'principal')
    OR (teacher_id = public.current_employee_id_for_school(school_id)
        AND public.i_teach(school_id, class_id, stream_id, subject_id, COALESCE(lesson_date, CURRENT_DATE))));

NOTIFY pgrst, 'reload schema';
