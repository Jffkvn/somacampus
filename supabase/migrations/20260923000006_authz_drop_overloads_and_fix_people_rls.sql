-- Fix 05: (1) record_learning_result gained a new overload — drop old signatures.
-- (2) people_school_read recursed via people joins — use auth_user_id / employees only.

DROP FUNCTION IF EXISTS public.record_learning_result(UUID, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, TEXT, UUID, JSONB);
DROP FUNCTION IF EXISTS public.record_learning_result(UUID, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, TEXT, UUID);
DROP FUNCTION IF EXISTS public.record_learning_result(UUID, UUID, UUID, UUID);

CREATE OR REPLACE FUNCTION public.record_learning_result(
  p_school_id UUID,
  p_student_id UUID,
  p_learning_activity_id UUID DEFAULT NULL,
  p_assignment_id UUID DEFAULT NULL,
  p_submission_id UUID DEFAULT NULL,
  p_learning_rubric_id UUID DEFAULT NULL,
  p_result_source TEXT DEFAULT 'score',
  p_score NUMERIC DEFAULT NULL,
  p_max_score NUMERIC DEFAULT 100,
  p_feedback TEXT DEFAULT NULL,
  p_marked_by UUID DEFAULT NULL,
  p_rubric_marks JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_score NUMERIC;
  v_id UUID;
  v_marker UUID;
BEGIN
  PERFORM public.assert_school_staff(p_school_id);
  IF p_learning_activity_id IS NULL AND p_assignment_id IS NULL THEN
    RAISE EXCEPTION 'record_learning_result: learning_activity_id or assignment_id is required';
  END IF;
  IF p_result_source = 'rubric' THEN
    v_score := public.compute_rubric_total(p_rubric_marks);
  ELSE
    v_score := p_score;
  END IF;
  v_marker := COALESCE(
    p_marked_by,
    (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1)
  );
  IF v_marker IS NULL THEN
    RAISE EXCEPTION 'record_learning_result: marker identity required';
  END IF;

  INSERT INTO public.learning_results (
    school_id, student_id, learning_activity_id, assignment_id, submission_id,
    learning_rubric_id, result_source, score, max_score, feedback, rubric_marks,
    marked_by, marked_at
  ) VALUES (
    p_school_id, p_student_id, p_learning_activity_id, p_assignment_id, p_submission_id,
    p_learning_rubric_id, p_result_source, v_score, p_max_score, p_feedback, p_rubric_marks,
    v_marker, now()
  )
  RETURNING id INTO v_id;

  IF p_assignment_id IS NOT NULL THEN
    UPDATE public.student_submissions
    SET score = v_score, teacher_feedback = p_feedback, teacher_review_status = 'reviewed'
    WHERE assignment_id = p_assignment_id AND student_id = p_student_id;
  END IF;
  IF p_submission_id IS NOT NULL THEN
    UPDATE public.learning_submissions SET state = 'reviewed' WHERE id = p_submission_id;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.record_learning_result(UUID, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, TEXT, UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_learning_result(UUID, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, TEXT, UUID, JSONB) TO authenticated;

-- people RLS without recursive people lookups
DROP POLICY IF EXISTS people_school_read ON public.people;
DROP POLICY IF EXISTS people_auth_read ON public.people;

-- Staff of a school may read people linked as students/employees in that school.
-- Use auth_user_id and employee rows only (no people→people recursion).
CREATE POLICY people_self_read ON public.people FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());

CREATE POLICY people_staff_read ON public.people FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.person_id = people.id
        AND public.is_school_staff_role(e.school_id, 'admin', 'principal', 'teacher', 'bursar')
    )
  );

CREATE POLICY people_student_staff_read ON public.people FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.student_enrolments se
      JOIN public.students s ON s.id = se.student_id
      WHERE s.person_id = people.id
        AND se.status = 'active'
        AND public.is_school_staff_role(se.school_id, 'admin', 'principal', 'teacher', 'bursar')
    )
  );

CREATE POLICY people_guardian_family_read ON public.people FOR SELECT TO authenticated
  USING (
    -- Guardian linked to a student whose person is the caller
    people.id IN (
      SELECT sg.guardian_person_id FROM public.student_guardians sg
      JOIN public.students s ON s.id = sg.student_id
      JOIN public.people sp ON sp.id = s.person_id
      WHERE sp.auth_user_id = auth.uid()
    )
    OR
    -- Student of a guardian caller
    people.id IN (
      SELECT s.person_id FROM public.students s
      JOIN public.student_guardians sg ON sg.student_id = s.id
      JOIN public.people gp ON gp.id = sg.guardian_person_id
      WHERE gp.auth_user_id = auth.uid()
    )
  );
