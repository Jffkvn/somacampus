-- Cross-audit P0 (GPT 6 Sol + live probe 2026-09-29):
-- SECURITY DEFINER mark/quiz/submission functions only checked auth.uid(),
-- so parent/student could write learning_results. people SELECT was USING(true).
-- Fail closed: staff-only academic writes; learner-only own quiz/submission.

-- ── 1. Shared staff assertion (reuse is_school_staff_role) ─────────────────
CREATE OR REPLACE FUNCTION public.assert_school_staff(p_school_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;
  IF NOT public.is_school_staff_role(p_school_id, 'admin', 'principal', 'teacher') THEN
    RAISE EXCEPTION 'staff role required for this school';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.assert_school_staff(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assert_school_staff(UUID) TO authenticated;

-- ── 2. record_learning_result — staff only ────────────────────────────────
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
    SET score = v_score,
        teacher_feedback = p_feedback,
        teacher_review_status = 'reviewed'
    WHERE assignment_id = p_assignment_id AND student_id = p_student_id;
  END IF;

  IF p_submission_id IS NOT NULL THEN
    UPDATE public.learning_submissions
    SET state = 'reviewed'
    WHERE id = p_submission_id;
  END IF;

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.record_learning_result(UUID, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, TEXT, UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_learning_result(UUID, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, TEXT, UUID, JSONB) TO authenticated;

-- ── 3. revise_learning_result — staff of that school only ─────────────────
CREATE OR REPLACE FUNCTION public.revise_learning_result(
  p_result_id UUID,
  p_score NUMERIC DEFAULT NULL,
  p_feedback TEXT DEFAULT NULL,
  p_rubric_marks JSONB DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old public.learning_results%ROWTYPE;
  v_new_id UUID;
  v_score NUMERIC;
  v_marker UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'revise_learning_result: authentication required';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'revise_learning_result: override reason is required';
  END IF;

  SELECT * INTO v_old FROM public.learning_results WHERE id = p_result_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'revise_learning_result: result not found';
  END IF;
  PERFORM public.assert_school_staff(v_old.school_id);

  v_score := COALESCE(p_score, public.compute_rubric_total(p_rubric_marks), v_old.score);
  v_marker := (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1);
  IF v_marker IS NULL THEN
    RAISE EXCEPTION 'revise_learning_result: marker identity required';
  END IF;

  INSERT INTO public.learning_results (
    school_id, student_id, learning_activity_id, assignment_id, submission_id,
    learning_rubric_id, quiz_id, result_source, score, max_score, feedback, rubric_marks,
    marked_by, marked_at
  ) VALUES (
    v_old.school_id, v_old.student_id, v_old.learning_activity_id, v_old.assignment_id, v_old.submission_id,
    v_old.learning_rubric_id, v_old.quiz_id, v_old.result_source,
    v_score, v_old.max_score,
    COALESCE(p_feedback, v_old.feedback),
    COALESCE(p_rubric_marks, v_old.rubric_marks),
    v_marker, now()
  )
  RETURNING id INTO v_new_id;

  UPDATE public.learning_results
  SET superseded_by = v_new_id
  WHERE id = p_result_id;

  RETURN v_new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.revise_learning_result(UUID, NUMERIC, TEXT, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revise_learning_result(UUID, NUMERIC, TEXT, JSONB, TEXT) TO authenticated;

-- ── 4. record_exam_mark — staff only ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.record_exam_mark(
  p_sitting_id UUID,
  p_student_id UUID,
  p_score NUMERIC,
  p_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sitting public.exam_sittings%ROWTYPE;
  v_person UUID;
  v_result_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'record_exam_mark: authentication required';
  END IF;

  SELECT * INTO v_sitting FROM public.exam_sittings WHERE id = p_sitting_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'record_exam_mark: sitting not found';
  END IF;
  PERFORM public.assert_school_staff(v_sitting.school_id);

  IF p_score < 0 OR p_score > v_sitting.max_marks THEN
    RAISE EXCEPTION 'record_exam_mark: score must be between 0 and max_marks';
  END IF;

  SELECT id INTO v_person FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'record_exam_mark: marker identity required';
  END IF;

  INSERT INTO public.learning_results (
    school_id, student_id, assignment_id, result_source, score, max_score, feedback, marked_by, marked_at
  ) VALUES (
    v_sitting.school_id,
    p_student_id,
    NULL,
    'exam',
    p_score,
    v_sitting.max_marks,
    COALESCE(p_note, 'Exam: ' || v_sitting.title),
    v_person,
    now()
  )
  RETURNING id INTO v_result_id;

  INSERT INTO public.exam_marks (
    school_id, sitting_id, student_id, score, note, learning_result_id, entered_by
  ) VALUES (
    v_sitting.school_id, p_sitting_id, p_student_id, p_score, p_note, v_result_id, v_person
  )
  ON CONFLICT (sitting_id, student_id) DO UPDATE
  SET score = EXCLUDED.score,
      note = EXCLUDED.note,
      learning_result_id = EXCLUDED.learning_result_id,
      entered_by = EXCLUDED.entered_by;

  RETURN v_result_id;
END;
$$;
REVOKE ALL ON FUNCTION public.record_exam_mark(UUID, UUID, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_exam_mark(UUID, UUID, NUMERIC, TEXT) TO authenticated;

-- ── 5. submit_learning_work — learner may only submit as self; staff may on behalf ──
CREATE OR REPLACE FUNCTION public.submit_learning_work(
  p_school_id UUID,
  p_assignment_id UUID,
  p_student_id UUID,
  p_text_body TEXT DEFAULT NULL,
  p_attachments JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_due DATE;
  v_attempt INT;
  v_state TEXT;
  v_late BOOLEAN;
  v_id UUID;
  v_is_self BOOLEAN;
  v_is_staff BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'submit_learning_work: authentication required';
  END IF;

  v_is_self := EXISTS (
    SELECT 1 FROM public.students s
    JOIN public.people p ON p.id = s.person_id
    WHERE s.id = p_student_id AND p.auth_user_id = auth.uid()
  );
  v_is_staff := public.is_school_staff_role(p_school_id, 'admin', 'principal', 'teacher');
  IF NOT (v_is_self OR v_is_staff) THEN
    RAISE EXCEPTION 'submit_learning_work: only the learner or school staff may submit';
  END IF;

  SELECT due_date INTO v_due
  FROM public.assignments
  WHERE id = p_assignment_id AND school_id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'submit_learning_work: assignment not found';
  END IF;

  SELECT COALESCE(MAX(attempt), 0) + 1 INTO v_attempt
  FROM public.learning_submissions
  WHERE assignment_id = p_assignment_id AND student_id = p_student_id;

  v_late := (v_due IS NOT NULL AND (now()::date) > v_due);
  v_state := CASE WHEN v_attempt = 1 THEN
    (CASE WHEN v_late THEN 'late' ELSE 'submitted' END)
  ELSE
    (CASE WHEN v_late THEN 'late' ELSE 'resubmitted' END)
  END;

  INSERT INTO public.learning_submissions (
    school_id, assignment_id, student_id, attempt,
    state, late, text_body, submitted_at
  ) VALUES (
    p_school_id, p_assignment_id, p_student_id, v_attempt,
    v_state, v_late, p_text_body, now()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_learning_work(UUID, UUID, UUID, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_learning_work(UUID, UUID, UUID, TEXT, JSONB) TO authenticated;

-- ── 6. Quiz attempt ownership ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.start_learning_quiz_attempt(
  p_quiz_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_student UUID;
  v_id UUID;
  v_n INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: authentication required';
  END IF;

  SELECT s.id INTO v_student
  FROM public.students s
  JOIN public.people p ON p.id = s.person_id
  WHERE p.auth_user_id = auth.uid()
  LIMIT 1;
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: learner account required';
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz not found';
  END IF;

  SELECT COUNT(*) INTO v_n FROM public.learning_quiz_attempts
  WHERE quiz_id = p_quiz_id AND student_id = v_student;

  INSERT INTO public.learning_quiz_attempts (
    quiz_id, student_id, attempt_no, state, started_at, expires_at
  ) VALUES (
    p_quiz_id, v_student, v_n + 1, 'draft', now(),
    CASE WHEN v_quiz.time_limit_minutes IS NOT NULL
      THEN now() + (v_quiz.time_limit_minutes || ' minutes')::interval
      ELSE NULL END
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_learning_quiz_attempt(
  p_attempt_id UUID,
  p_answers JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.learning_quiz_attempts%ROWTYPE;
  v_quiz public.learning_quizzes%ROWTYPE;
  v_items JSONB;
  v_result JSONB;
  v_result_id UUID;
  v_is_owner BOOLEAN;
  v_is_staff BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: authentication required';
  END IF;

  SELECT * INTO v_attempt
  FROM public.learning_quiz_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: attempt not found';
  END IF;

  v_is_owner := EXISTS (
    SELECT 1 FROM public.students s
    JOIN public.people p ON p.id = s.person_id
    WHERE s.id = v_attempt.student_id AND p.auth_user_id = auth.uid()
  );
  SELECT school_id INTO v_quiz FROM public.learning_quizzes WHERE id = v_attempt.quiz_id;
  v_is_staff := public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher');
  IF NOT (v_is_owner OR v_is_staff) THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: only the attempt owner or staff may submit';
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = v_attempt.quiz_id;
  IF v_quiz.learning_activity_id IS NULL THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: quiz is not linked to a learning_activity';
  END IF;
  IF v_quiz.allow_retakes IS FALSE AND v_attempt.attempt_no > 1 THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: retakes are not allowed';
  END IF;
  IF v_attempt.expires_at IS NOT NULL AND now() > v_attempt.expires_at + interval '5 minutes' THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: time limit exceeded';
  END IF;
  IF v_attempt.state <> 'draft' THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: attempt already submitted';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'question_id', qi.question_id::text,
    'question_type', q.question_type,
    'answer_key', q.answer_key,
    'marks', qi.marks
  )), '[]'::jsonb) INTO v_items
  FROM public.learning_quiz_items qi
  JOIN public.learning_quiz_questions q ON q.id = qi.question_id
  WHERE qi.quiz_id = v_attempt.quiz_id;

  v_result := public.score_quiz_answers(v_items, COALESCE(p_answers, v_attempt.answers));

  UPDATE public.learning_quiz_attempts
  SET answers = COALESCE(p_answers, answers),
      state = 'scored',
      auto_score_breakdown = v_result->'breakdown',
      score = (v_result->>'score')::numeric,
      max_score = (v_result->>'max_score')::numeric,
      submitted_at = now()
  WHERE id = p_attempt_id;

  INSERT INTO public.learning_results (
    school_id, student_id, learning_activity_id, quiz_id, result_source,
    score, max_score, feedback, marked_by, marked_at
  ) VALUES (
    v_quiz.school_id, v_attempt.student_id, v_quiz.learning_activity_id, v_quiz.id, 'quiz',
    (v_result->>'score')::numeric, (v_result->>'max_score')::numeric,
    'Deterministic quiz score',
    (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1),
    now()
  )
  RETURNING id INTO v_result_id;

  RETURN v_result_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_learning_quiz_attempt(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_learning_quiz_attempt(UUID, JSONB) TO authenticated;
REVOKE ALL ON FUNCTION public.start_learning_quiz_attempt(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_learning_quiz_attempt(UUID) TO authenticated;

-- ── 7. people contact RLS — school-scoped, no world read ──────────────────
DROP POLICY IF EXISTS people_auth_read ON public.people;
CREATE POLICY people_school_read ON public.people FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR id IN (
      SELECT s.person_id FROM public.students s
      WHERE public.is_school_staff_role(
        (SELECT se.school_id FROM public.student_enrolments se
          WHERE se.student_id = s.id AND se.status = 'active'
          LIMIT 1),
        'admin', 'principal', 'teacher', 'bursar')
    )
    OR id IN (
      SELECT e.person_id FROM public.employees e
      WHERE public.is_school_staff_role(e.school_id, 'admin', 'principal', 'teacher', 'bursar')
    )
    OR id IN (
      SELECT sg.guardian_person_id FROM public.student_guardians sg
      WHERE sg.student_id IN (
        SELECT s.id FROM public.students s
        JOIN public.people p ON p.id = s.person_id
        WHERE p.auth_user_id = auth.uid()
      )
    )
    OR id IN (
      SELECT s.person_id FROM public.students s
      WHERE s.id IN (
        SELECT sg.student_id FROM public.student_guardians sg
        WHERE sg.guardian_person_id IN (
          SELECT p.id FROM public.people p WHERE p.auth_user_id = auth.uid()
        )
      )
    )
  );

-- ── 8. learning_results read — staff of school, or self/child ─────────────
DROP POLICY IF EXISTS learning_results_staff_read ON public.learning_results;
DROP POLICY IF EXISTS learning_results_auth_read ON public.learning_results;
CREATE POLICY learning_results_scoped_read ON public.learning_results FOR SELECT TO authenticated
  USING (
    public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher', 'bursar')
    OR student_id IN (
      SELECT s.id FROM public.students s
      JOIN public.people p ON p.id = s.person_id
      WHERE p.auth_user_id = auth.uid()
    )
    OR student_id IN (
      SELECT sg.student_id FROM public.student_guardians sg
      WHERE sg.guardian_person_id IN (
        SELECT p.id FROM public.people p WHERE p.auth_user_id = auth.uid()
      )
    )
  );
