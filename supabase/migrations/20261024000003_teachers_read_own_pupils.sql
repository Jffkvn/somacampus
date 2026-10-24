-- Teachers read only their own pupils, in the database (owner, 23 October 2026; deferred in fe03d3d).
-- Also closes five pupil tables that any signed-in user could read: students, student_enrolments,
-- student_submissions, interventions and academic_assessment_audit_logs (USING true).
--
-- Who may read a pupil's records:
--   * principal, school office and bursar: every pupil of their school (unchanged);
--   * a teacher: pupils now in a class or stream they class-teach or teach (approved and in date), and
--     pupils in the online lessons they teach;
--   * a parent: their own children; a pupil: themselves (unchanged).
-- Each rule decides once per query (private.my_staff_student_ids). Proof:
-- supabase/tests/teachers_read_own_pupils.sql (before/after rows for each of the six roles).

CREATE OR REPLACE FUNCTION private.my_staff_student_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  -- Principal, office and bursar: every pupil ever enrolled at their school.
  SELECT se.student_id FROM public.student_enrolments se
  WHERE se.school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
  UNION
  -- Teachers: pupils now in a class or stream they class-teach or teach (a whole-class row covers every stream).
  SELECT se.student_id FROM public.student_enrolments se
  JOIN (
    SELECT ct.school_id, ct.class_id, ct.stream_id
    FROM public.class_teachers ct
    JOIN public.employees e ON e.id = ct.teacher_id JOIN public.people p ON p.id = e.person_id
    WHERE p.auth_user_id = auth.uid()
      AND ct.effective_from <= CURRENT_DATE AND (ct.effective_to IS NULL OR ct.effective_to > CURRENT_DATE)
    UNION
    SELECT ta.school_id, ta.class_id, ta.stream_id
    FROM public.teaching_allocations ta
    JOIN public.employees e ON e.id = ta.teacher_id JOIN public.people p ON p.id = e.person_id
    WHERE p.auth_user_id = auth.uid() AND ta.status = 'approved'
      AND ta.effective_from <= CURRENT_DATE AND (ta.effective_to IS NULL OR ta.effective_to >= CURRENT_DATE)
  ) g ON g.school_id = se.school_id AND g.class_id = se.class_id AND (g.stream_id IS NULL OR se.stream_id = g.stream_id)
  WHERE se.status = 'active' AND se.school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher']))
  UNION
  -- Online teachers: pupils enrolled in the online offerings they teach (the online centre's own rule).
  SELECT oe.student_id FROM public.online_enrolments oe
  JOIN public.online_teaching_assignments ota ON ota.offering_id = oe.offering_id AND ota.school_id = oe.school_id
  JOIN public.online_teacher_engagements ote ON ote.id = ota.engagement_id
  JOIN public.employees e ON e.id = ote.employee_id JOIN public.people p ON p.id = e.person_id
  WHERE p.auth_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION private.my_staff_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.my_staff_student_ids() TO authenticated;

-- Staff pupils plus a parent's children and a pupil's own record.
CREATE OR REPLACE FUNCTION private.my_readable_student_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT private.my_staff_student_ids()
  UNION SELECT public.my_child_student_ids()
  UNION SELECT public.my_own_student_ids()
$$;
REVOKE ALL ON FUNCTION private.my_readable_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.my_readable_student_ids() TO authenticated;

-- Names: staff read the pupils above (active enrolments only, as before); family and staff names unchanged.
CREATE OR REPLACE FUNCTION public.my_readable_person_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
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
  WHERE se.status = 'active' AND se.student_id IN (SELECT private.my_staff_student_ids())
$$;

-- Pupil tables open to any signed-in user.
ALTER POLICY students_auth_read ON public.students
  USING (id IN (SELECT private.my_readable_student_ids()));
ALTER POLICY student_enrolments_auth_read ON public.student_enrolments
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR student_id IN (SELECT private.my_readable_student_ids()));
ALTER POLICY student_submissions_auth_read ON public.student_submissions
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR student_id IN (SELECT private.my_readable_student_ids()));
ALTER POLICY interventions_auth_read ON public.interventions
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR student_id IN (SELECT private.my_staff_student_ids()));
ALTER POLICY academic_assessment_audit_logs_read ON public.academic_assessment_audit_logs
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR student_id IN (SELECT private.my_staff_student_ids()));

-- Guardians, documents and emergency contacts: staff read only the pupils above.
ALTER POLICY student_guardians_staff_read ON public.student_guardians
  USING (student_id IN (SELECT private.my_staff_student_ids()));
ALTER POLICY student_documents_staff_read ON public.student_documents
  USING (student_id IN (SELECT private.my_staff_student_ids()));
ALTER POLICY student_emergency_contacts_staff_read ON public.student_emergency_contacts
  USING (student_id IN (SELECT private.my_staff_student_ids()));

-- Marks, homework, quiz attempts and reports: leadership and bursar keep the whole school; a teacher only
-- their own pupils. The ALL policies have no separate write check, so a teacher's writes follow the same
-- rule (their own pupils); learning_suggestions and promotion_records keep their existing write checks.
ALTER POLICY learning_results_staff_all ON public.learning_results
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY learning_results_staff_read ON public.learning_results
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY learning_submissions_staff_all ON public.learning_submissions
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY learning_quiz_attempts_staff_read ON public.learning_quiz_attempts
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY learning_suggestions_staff_all ON public.learning_suggestions
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY exam_marks_staff_read ON public.exam_marks
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY issued_reports_staff_read ON public.issued_reports
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY promotion_records_staff ON public.promotion_records
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY learning_coach_assignments_staff_all ON public.learning_coach_assignments
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));
ALTER POLICY learning_coach_confirmations_staff_read ON public.learning_coach_confirmations
  USING (school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']))
    OR (school_id IN (SELECT private.my_role_school_ids(ARRAY['teacher'])) AND student_id IN (SELECT private.my_staff_student_ids())));

NOTIFY pgrst, 'reload schema';
