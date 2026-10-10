-- 05/06 left multiple record_learning_result overloads (CREATE OR REPLACE
-- adds a signature when defaults differ). Keep only the staff-guarded one.

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'record_learning_result'
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s', r.sig);
  END LOOP;
END $$;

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
