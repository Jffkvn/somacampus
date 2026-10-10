-- =============================================================================
-- Migration: 20261001000002_teacher_quiz_hardening.sql
-- Description: Phase A Remediation Hardening:
--   1. Authoritative delayed release check (SECURITY DEFINER) preventing fail-open
--   2. Guardian RLS policy on learning_quizzes
--   3. Raw attempt score protection (REVOKE SELECT on score & breakdown from authenticated)
--   4. Expiry deadline NULL-safe protection (IS DISTINCT FROM) in attempt trigger
--   5. Assessed question freeze (shared question Copy-on-Write + UPDATE trigger)
--   6. Quiz-level concurrency advisory locking across start, edit, publish, submit
--   7. Unified teacher context authorization helper across save, publish, archive
--   8. Authorized archive_learning_quiz RPC
--   9. Staff submissions RPC get_staff_quiz_submissions
-- =============================================================================

BEGIN;

-- ── 1. Authoritative Quiz Result Release Evaluator ────────────────────────────
-- Runs SECURITY DEFINER so that regardless of caller's quiz RLS visibility,
-- delayed release is evaluated authoritatively from the live quiz record.
CREATE OR REPLACE FUNCTION public.is_quiz_result_released(p_quiz_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_release timestamptz;
BEGIN
  IF p_quiz_id IS NULL THEN
    RETURN TRUE;
  END IF;

  SELECT release_results_at INTO v_release
  FROM public.learning_quizzes
  WHERE id = p_quiz_id;

  IF NOT FOUND THEN
    -- Quiz not found, fail closed (never leak scores for unresolvable quiz IDs)
    RETURN FALSE;
  END IF;

  IF v_release IS NULL THEN
    -- No delayed release scheduled, results are released immediately
    RETURN TRUE;
  END IF;

  RETURN now() >= v_release;
END;
$$;

REVOKE ALL ON FUNCTION public.is_quiz_result_released(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_quiz_result_released(UUID) TO authenticated;

-- ── 2. Unified Teacher Context Authorization Helper ──────────────────────────
-- Single authoritative validator for physical allocations, official appointments,
-- online instructors, and sequence-linked curricula across save, publish, and archive.
CREATE OR REPLACE FUNCTION public.is_teacher_authorized_for_quiz_context(
  p_school_id UUID,
  p_class_id UUID,
  p_subject_id UUID,
  p_stream_id UUID,
  p_online_offering_id UUID,
  p_teaching_sequence_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_employee_id UUID;
  v_seq_class_id UUID;
  v_seq_subject_id UUID;
  v_seq_stream_id UUID;
  v_now_date DATE := CURRENT_DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Leadership retains school-wide authoring & governance rights
  IF public.is_school_staff_role(p_school_id, 'admin', 'principal') THEN
    RETURN TRUE;
  END IF;

  -- 2. Non-leadership must have teacher staff role in this school
  IF NOT public.is_school_staff_role(p_school_id, 'teacher') THEN
    RETURN FALSE;
  END IF;

  SELECT e.id INTO v_employee_id
  FROM public.employees e
  JOIN public.people p ON p.id = e.person_id
  WHERE p.auth_user_id = auth.uid() AND e.school_id = p_school_id
  LIMIT 1;

  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 3. Check Physical Class Context
  IF p_class_id IS NOT NULL AND p_subject_id IS NOT NULL THEN
    -- Must have an active official appointment (not revoked)
    IF NOT public.is_active_official_subject(p_school_id, v_employee_id, p_subject_id) THEN
      RETURN FALSE;
    END IF;

    -- Must have an active or approved teaching allocation
    IF NOT EXISTS (
      SELECT 1 FROM public.teaching_allocations ta
      WHERE ta.school_id = p_school_id
        AND ta.teacher_id = v_employee_id
        AND ta.class_id = p_class_id
        AND ta.subject_id = p_subject_id
        AND ta.status IN ('active', 'approved')
        AND (ta.effective_from IS NULL OR ta.effective_from <= v_now_date)
        AND (ta.effective_to IS NULL OR ta.effective_to >= v_now_date)
        AND (p_stream_id IS NULL OR ta.stream_id IS NULL OR ta.stream_id = p_stream_id)
    ) THEN
      RETURN FALSE;
    END IF;

    RETURN TRUE;
  END IF;

  -- 4. Check Online Offering Context
  IF p_online_offering_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.online_offerings oo
      WHERE oo.id = p_online_offering_id
        AND oo.school_id = p_school_id
        AND (oo.instructor_employee_id = v_employee_id OR oo.created_by = (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1))
    ) THEN
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  -- 5. Check Teaching Sequence Context
  IF p_teaching_sequence_id IS NOT NULL THEN
    SELECT sow.class_id, sow.subject_id, sow.stream_id
    INTO v_seq_class_id, v_seq_subject_id, v_seq_stream_id
    FROM public.teaching_sequences ts
    JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
    JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
    WHERE ts.id = p_teaching_sequence_id AND sow.school_id = p_school_id;

    IF v_seq_class_id IS NOT NULL AND v_seq_subject_id IS NOT NULL THEN
      IF NOT public.is_active_official_subject(p_school_id, v_employee_id, v_seq_subject_id) THEN
        RETURN FALSE;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.teaching_allocations ta
        WHERE ta.school_id = p_school_id
          AND ta.teacher_id = v_employee_id
          AND ta.class_id = v_seq_class_id
          AND ta.subject_id = v_seq_subject_id
          AND ta.status IN ('active', 'approved')
          AND (ta.effective_from IS NULL OR ta.effective_from <= v_now_date)
          AND (ta.effective_to IS NULL OR ta.effective_to >= v_now_date)
          AND (v_seq_stream_id IS NULL OR ta.stream_id IS NULL OR ta.stream_id = v_seq_stream_id)
      ) THEN
        RETURN FALSE;
      END IF;

      RETURN TRUE;
    END IF;

    RETURN FALSE;
  END IF;

  RETURN FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_teacher_authorized_for_quiz_context(UUID, UUID, UUID, UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_teacher_authorized_for_quiz_context(UUID, UUID, UUID, UUID, UUID, UUID) TO authenticated;

-- ── 3. Hardened RLS on learning_results ───────────────────────────────────────
DROP POLICY IF EXISTS learning_results_scoped_read ON public.learning_results;
DROP POLICY IF EXISTS learning_results_staff_read ON public.learning_results;
CREATE POLICY learning_results_staff_read ON public.learning_results
  FOR SELECT TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher', 'bursar'));

DROP POLICY IF EXISTS learning_results_student_read ON public.learning_results;
CREATE POLICY learning_results_student_read ON public.learning_results
  FOR SELECT TO authenticated
  USING (
    student_id IN (
      SELECT st.id FROM public.students st
      JOIN public.people p ON p.id = st.person_id
      WHERE p.auth_user_id = auth.uid()
    )
    AND (quiz_id IS NULL OR public.is_quiz_result_released(quiz_id))
  );

DROP POLICY IF EXISTS learning_results_guardian_read ON public.learning_results;
CREATE POLICY learning_results_guardian_read ON public.learning_results
  FOR SELECT TO authenticated
  USING (
    student_id IN (
      SELECT sg.student_id FROM public.student_guardians sg
      JOIN public.people p ON p.id = sg.guardian_person_id
      WHERE p.auth_user_id = auth.uid()
    )
    AND (quiz_id IS NULL OR public.is_quiz_result_released(quiz_id))
  );

-- ── 4. Guardian RLS on learning_quizzes ───────────────────────────────────────
DROP POLICY IF EXISTS learning_quizzes_guardian_read ON public.learning_quizzes;
CREATE POLICY learning_quizzes_guardian_read ON public.learning_quizzes
  FOR SELECT TO authenticated
  USING (
    is_published AND status = 'published'
    AND (
      (
        class_id IS NOT NULL AND class_id IN (
          SELECT se.class_id FROM public.student_enrolments se
          JOIN public.student_guardians sg ON sg.student_id = se.student_id
          JOIN public.people pp ON pp.id = sg.guardian_person_id
          WHERE pp.auth_user_id = auth.uid() AND se.status = 'active'
        )
      )
      OR
      (
        online_offering_id IS NOT NULL AND online_offering_id IN (
          SELECT oe.offering_id FROM public.online_enrolments oe
          JOIN public.student_guardians sg ON sg.student_id = oe.student_id
          JOIN public.people pp ON pp.id = sg.guardian_person_id
          WHERE pp.auth_user_id = auth.uid() AND oe.status = 'active'
        )
      )
    )
  );

-- ── 5. Attempt Table Score Protection ─────────────────────────────────────────
-- Revoke direct SELECT on score and breakdown columns from authenticated users.
-- Learners read safe attempt metadata directly and read scores through
-- get_learner_quiz_attempt; staff read through get_staff_quiz_submissions.
REVOKE SELECT (score, auto_score_breakdown) ON public.learning_quiz_attempts FROM authenticated;

-- ── 6. Hardened Attempt Lifecycle Guard Trigger ──────────────────────────────
CREATE OR REPLACE FUNCTION public.check_learning_quiz_attempt_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 1. Identity columns are strictly immutable
  IF NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.quiz_id IS DISTINCT FROM OLD.quiz_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.attempt_no IS DISTINCT FROM OLD.attempt_no
     OR NEW.started_at IS DISTINCT FROM OLD.started_at THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_IDENTITY: attempt identity and start time cannot be modified';
  END IF;

  -- 2. Expiry timestamp is strictly immutable (cannot be cleared with NULL, extended, or shortened)
  IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_EXPIRY: attempt expiry time cannot be modified';
  END IF;

  -- 3. Scored attempts are completely immutable
  IF OLD.state = 'scored' THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_SCORED_ATTEMPT: scored attempts are immutable';
  END IF;

  -- 4. Submitted attempts cannot be reverted to draft
  IF OLD.state = 'submitted' AND NEW.state = 'draft' THEN
    RAISE EXCEPTION 'CANNOT_RESET_SUBMITTED_ATTEMPT: submitted attempts cannot be returned to draft';
  END IF;

  -- 5. Only answers and updated_at can be mutated during draft state
  -- State transitions to submitted/scored must go through submit_learning_quiz_attempt
  IF OLD.state = 'draft' THEN
    IF NEW.state IS DISTINCT FROM OLD.state THEN
      IF current_setting('soma.submitting_attempt', true) IS DISTINCT FROM 'true' THEN
        RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_STATE: state transitions must occur through submit_learning_quiz_attempt';
      END IF;
    END IF;

    IF NEW.score IS NOT NULL OR NEW.max_score IS NOT NULL OR NEW.auto_score_breakdown IS NOT NULL OR NEW.submitted_at IS NOT NULL THEN
      IF current_setting('soma.submitting_attempt', true) IS DISTINCT FROM 'true' THEN
        NEW.score := NULL;
        NEW.max_score := NULL;
        NEW.auto_score_breakdown := NULL;
        NEW.submitted_at := NULL;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ── 7. Assessed Question Freeze Trigger ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_learning_quiz_question_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- If this question is referenced in ANY quiz that has attempts, its content and marks are frozen
  IF EXISTS (
    SELECT 1 FROM public.learning_quiz_items qi
    JOIN public.learning_quiz_attempts a ON a.quiz_id = qi.quiz_id
    WHERE qi.question_id = OLD.id
  ) THEN
    IF NEW.prompt IS DISTINCT FROM OLD.prompt
       OR NEW.options IS DISTINCT FROM OLD.options
       OR NEW.answer_key IS DISTINCT FROM OLD.answer_key
       OR NEW.question_type IS DISTINCT FROM OLD.question_type
       OR NEW.default_marks IS DISTINCT FROM OLD.default_marks THEN
      RAISE EXCEPTION 'CANNOT_MUTATE_ASSESSED_QUESTION: question is referenced by a quiz with learner attempts; create a new question version.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_learning_quiz_question_update ON public.learning_quiz_questions;
CREATE TRIGGER trg_check_learning_quiz_question_update
  BEFORE UPDATE ON public.learning_quiz_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.check_learning_quiz_question_update();

-- ── 8. Authorized Archive Quiz RPC ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.archive_learning_quiz(p_quiz_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'archive_learning_quiz: authentication required';
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'archive_learning_quiz: quiz not found';
  END IF;

  IF NOT public.is_teacher_authorized_for_quiz_context(
    v_quiz.school_id, v_quiz.class_id, v_quiz.subject_id,
    v_quiz.stream_id, v_quiz.online_offering_id, v_quiz.teaching_sequence_id
  ) THEN
    RAISE EXCEPTION 'archive_learning_quiz: caller is not authorized to archive this quiz';
  END IF;

  UPDATE public.learning_quizzes
  SET is_published = false,
      status = 'archived',
      updated_at = now()
  WHERE id = p_quiz_id;
END;
$$;

REVOKE ALL ON FUNCTION public.archive_learning_quiz(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archive_learning_quiz(UUID) TO authenticated;

-- ── 9. Staff Submissions Roster RPC ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_staff_quiz_submissions(p_quiz_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'get_staff_quiz_submissions: authentication required';
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'get_staff_quiz_submissions: quiz not found';
  END IF;

  IF NOT public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher') THEN
    RAISE EXCEPTION 'get_staff_quiz_submissions: staff role required';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'attempt_id', a.id,
    'student_id', a.student_id,
    'admission_number', s.admission_number,
    'student_name', p.first_name || ' ' || p.last_name,
    'attempt_no', a.attempt_no,
    'state', a.state,
    'score', a.score,
    'max_score', a.max_score,
    'submitted_at', a.submitted_at,
    'updated_at', a.updated_at
  ) ORDER BY a.updated_at DESC), '[]'::jsonb) INTO v_result
  FROM public.learning_quiz_attempts a
  JOIN public.students s ON s.id = a.student_id
  JOIN public.people p ON p.id = s.person_id
  WHERE a.quiz_id = p_quiz_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_staff_quiz_submissions(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_staff_quiz_submissions(UUID) TO authenticated;

-- ── 10. Update save_learning_quiz_draft (Locks, Context Auth, Copy-on-Write) ──
CREATE OR REPLACE FUNCTION public.save_learning_quiz_draft(
  p_quiz JSONB,
  p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id UUID;
  v_quiz_id UUID;
  v_title TEXT;
  v_creator UUID;
  v_item JSONB;
  v_qid UUID;
  v_has_attempts BOOLEAN := false;
  v_order INT := 0;
  v_existing_school_id UUID;
  v_q_school_id UUID;
  v_class_id UUID;
  v_subject_id UUID;
  v_stream_id UUID;
  v_offering_id UUID;
  v_teaching_seq_id UUID;
  v_activity_id UUID;
  v_retained_ids UUID[] := '{}';
  v_existing_quiz public.learning_quizzes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: authentication required';
  END IF;

  v_school_id := (p_quiz->>'school_id')::uuid;
  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: school_id required';
  END IF;

  v_title := btrim(COALESCE(p_quiz->>'title', ''));
  IF length(v_title) < 2 THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: title must be at least 2 characters';
  END IF;

  -- 1. Academic Reference Ownership & Compatibility Validation
  v_class_id := NULLIF(p_quiz->>'class_id', '')::uuid;
  IF v_class_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = v_class_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: class does not belong to caller school';
    END IF;
  END IF;

  v_subject_id := NULLIF(p_quiz->>'subject_id', '')::uuid;
  IF v_subject_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: subject does not belong to caller school';
    END IF;
  END IF;

  v_stream_id := NULLIF(p_quiz->>'stream_id', '')::uuid;
  IF v_stream_id IS NOT NULL THEN
    IF v_class_id IS NULL THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: stream requires class selection';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.streams WHERE id = v_stream_id AND school_id = v_school_id AND class_id = v_class_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: stream does not belong to selected class in caller school';
    END IF;
  END IF;

  v_offering_id := NULLIF(p_quiz->>'online_offering_id', '')::uuid;
  IF v_offering_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.online_offerings WHERE id = v_offering_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: online offering does not belong to caller school';
    END IF;
  END IF;

  v_teaching_seq_id := NULLIF(p_quiz->>'teaching_sequence_id', '')::uuid;
  IF v_teaching_seq_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.teaching_sequences ts
      JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
      JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
      WHERE ts.id = v_teaching_seq_id AND sow.school_id = v_school_id
    ) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: teaching sequence does not belong to caller school';
    END IF;
  END IF;

  v_activity_id := NULLIF(p_quiz->>'learning_activity_id', '')::uuid;
  IF v_activity_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.learning_activities WHERE id = v_activity_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: learning activity does not belong to caller school';
    END IF;
  END IF;

  -- 2. Authoritative Teacher Context Authorization
  IF NOT public.is_teacher_authorized_for_quiz_context(
    v_school_id, v_class_id, v_subject_id, v_stream_id, v_offering_id, v_teaching_seq_id
  ) THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: teacher is not allocated to teach this class and subject';
  END IF;

  SELECT id INTO v_creator FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;

  -- 3. Target Quiz ID Validation & Advisory Lock
  IF p_quiz->>'id' IS NOT NULL AND length(p_quiz->>'id') > 0 THEN
    v_quiz_id := (p_quiz->>'id')::uuid;
    SELECT * INTO v_existing_quiz FROM public.learning_quizzes WHERE id = v_quiz_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: target quiz does not exist';
    END IF;
    IF v_existing_quiz.school_id <> v_school_id THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: cross-school quiz modification prohibited';
    END IF;
  ELSE
    v_quiz_id := gen_random_uuid();
  END IF;

  -- Concurrency serialization on the quiz
  PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || v_quiz_id::text));

  -- Re-check attempts under transaction lock
  SELECT EXISTS (
    SELECT 1 FROM public.learning_quiz_attempts
    WHERE quiz_id = v_quiz_id
  ) INTO v_has_attempts;

  IF v_has_attempts THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_ASSESSED_QUIZ: Quiz already has learner attempts in progress or completed. Create a new version to modify questions.';
  END IF;

  -- 4. Upsert Quiz Record
  INSERT INTO public.learning_quizzes (
    id, school_id, class_id, subject_id, stream_id,
    online_offering_id, teaching_sequence_id, learning_activity_id,
    title, instructions, pass_mark, max_attempts, is_published, status,
    time_limit_seconds, shuffle_questions, shuffle_options, allow_retakes,
    release_results_at, created_by, updated_at
  ) VALUES (
    v_quiz_id,
    v_school_id,
    v_class_id,
    v_subject_id,
    v_stream_id,
    v_offering_id,
    v_teaching_seq_id,
    v_activity_id,
    v_title,
    NULLIF(btrim(COALESCE(p_quiz->>'instructions', '')), ''),
    NULLIF(p_quiz->>'pass_mark', '')::numeric,
    COALESCE(NULLIF(p_quiz->>'max_attempts', '')::int, 1),
    COALESCE(v_existing_quiz.is_published, false),
    COALESCE(v_existing_quiz.status, 'draft'),
    NULLIF(p_quiz->>'time_limit_seconds', '')::int,
    COALESCE((p_quiz->>'shuffle_questions')::boolean, false),
    COALESCE((p_quiz->>'shuffle_options')::boolean, false),
    COALESCE((p_quiz->>'allow_retakes')::boolean, true),
    CASE WHEN p_quiz ? 'release_results_at'
      THEN NULLIF(p_quiz->>'release_results_at', '')::timestamptz
      ELSE v_existing_quiz.release_results_at END,
    v_creator,
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    class_id = EXCLUDED.class_id,
    subject_id = EXCLUDED.subject_id,
    stream_id = EXCLUDED.stream_id,
    online_offering_id = EXCLUDED.online_offering_id,
    teaching_sequence_id = COALESCE(EXCLUDED.teaching_sequence_id, learning_quizzes.teaching_sequence_id),
    learning_activity_id = COALESCE(EXCLUDED.learning_activity_id, learning_quizzes.learning_activity_id),
    title = EXCLUDED.title,
    instructions = EXCLUDED.instructions,
    pass_mark = EXCLUDED.pass_mark,
    max_attempts = EXCLUDED.max_attempts,
    time_limit_seconds = EXCLUDED.time_limit_seconds,
    shuffle_questions = EXCLUDED.shuffle_questions,
    shuffle_options = EXCLUDED.shuffle_options,
    allow_retakes = EXCLUDED.allow_retakes,
    release_results_at = CASE WHEN p_quiz ? 'release_results_at'
      THEN NULLIF(p_quiz->>'release_results_at', '')::timestamptz
      ELSE learning_quizzes.release_results_at END,
    updated_at = now();

  -- 5. Process Questions & Items with Copy-on-Write Protection for Shared Assessed Questions
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    v_order := v_order + 1;
    IF v_item->>'id' IS NOT NULL AND length(v_item->>'id') > 0 THEN
      v_qid := (v_item->>'id')::uuid;
      SELECT school_id INTO v_q_school_id FROM public.learning_quiz_questions WHERE id = v_qid;
      IF FOUND AND v_q_school_id <> v_school_id THEN
        RAISE EXCEPTION 'save_learning_quiz_draft: cross-school question modification prohibited';
      END IF;

      -- Check if this question is referenced in ANY assessed quiz
      IF EXISTS (
        SELECT 1 FROM public.learning_quiz_items qi
        JOIN public.learning_quiz_attempts a ON a.quiz_id = qi.quiz_id
        WHERE qi.question_id = v_qid
      ) THEN
        -- Copy-on-write: assign new UUID so assessed historical questions cannot be rewritten
        v_qid := gen_random_uuid();
      END IF;
    ELSE
      v_qid := gen_random_uuid();
    END IF;

    v_retained_ids := array_append(v_retained_ids, v_qid);

    INSERT INTO public.learning_quiz_questions (
      id, school_id, question_type, prompt, options, answer_key, default_marks, created_by, updated_at
    ) VALUES (
      v_qid,
      v_school_id,
      v_item->>'question_type',
      btrim(COALESCE(v_item->>'prompt', '')),
      COALESCE(v_item->'options', '[]'::jsonb),
      COALESCE(v_item->'answer_key', '{}'::jsonb),
      COALESCE(NULLIF(v_item->>'marks', '')::numeric, 1),
      v_creator,
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      question_type = EXCLUDED.question_type,
      prompt = EXCLUDED.prompt,
      options = EXCLUDED.options,
      answer_key = EXCLUDED.answer_key,
      default_marks = EXCLUDED.default_marks,
      updated_at = now();

    INSERT INTO public.learning_quiz_items (quiz_id, question_id, sort_order, marks, is_active)
    VALUES (v_quiz_id, v_qid, v_order, COALESCE(NULLIF(v_item->>'marks', '')::numeric, 1), true)
    ON CONFLICT (quiz_id, question_id) DO UPDATE SET
      sort_order = EXCLUDED.sort_order,
      marks = EXCLUDED.marks,
      is_active = true;
  END LOOP;

  -- Soft-archival for removed items (Archive-Never-Delete)
  UPDATE public.learning_quiz_items
  SET is_active = false
  WHERE quiz_id = v_quiz_id
    AND NOT (question_id = ANY(v_retained_ids));

  RETURN v_quiz_id;
END;
$$;

-- ── 11. Update publish_learning_quiz (Locking & Context Authorization) ────────
CREATE OR REPLACE FUNCTION public.publish_learning_quiz(p_quiz_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_items_count INT;
  v_item RECORD;
  v_opt_count INT;
  v_pairs_count INT;
  v_acc_count INT;
  v_total_marks NUMERIC := 0;
  v_left_texts TEXT[];
  v_pair RECORD;
  v_opt RECORD;
  v_opt_ids TEXT[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'publish_learning_quiz: authentication required';
  END IF;

  -- Acquire concurrency lock on the quiz
  PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || p_quiz_id::text));

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'publish_learning_quiz: quiz not found';
  END IF;

  -- Authorize caller for the quiz context
  IF NOT public.is_teacher_authorized_for_quiz_context(
    v_quiz.school_id, v_quiz.class_id, v_quiz.subject_id,
    v_quiz.stream_id, v_quiz.online_offering_id, v_quiz.teaching_sequence_id
  ) THEN
    RAISE EXCEPTION 'publish_learning_quiz: caller is not authorized for this quiz context';
  END IF;

  IF length(btrim(COALESCE(v_quiz.title, ''))) < 2 THEN
    RAISE EXCEPTION 'publish_learning_quiz: quiz title must be at least 2 characters';
  END IF;

  IF v_quiz.class_id IS NULL AND v_quiz.online_offering_id IS NULL AND v_quiz.teaching_sequence_id IS NULL THEN
    RAISE EXCEPTION 'publish_learning_quiz: class or online offering parent context required';
  END IF;

  IF v_quiz.class_id IS NOT NULL AND v_quiz.subject_id IS NULL THEN
    RAISE EXCEPTION 'publish_learning_quiz: subject is required for physical class quiz';
  END IF;

  SELECT count(*) INTO v_items_count
  FROM public.learning_quiz_items
  WHERE quiz_id = p_quiz_id AND is_active;

  IF v_items_count = 0 THEN
    RAISE EXCEPTION 'publish_learning_quiz: quiz must contain at least one question';
  END IF;

  FOR v_item IN
    SELECT q.*, qi.marks
    FROM public.learning_quiz_items qi
    JOIN public.learning_quiz_questions q ON q.id = qi.question_id
    WHERE qi.quiz_id = p_quiz_id AND qi.is_active
  LOOP
    IF length(btrim(COALESCE(v_item.prompt, ''))) = 0 THEN
      RAISE EXCEPTION 'publish_learning_quiz: question prompt cannot be empty';
    END IF;
    IF v_item.marks IS NULL OR v_item.marks <= 0 THEN
      RAISE EXCEPTION 'publish_learning_quiz: question marks must be positive';
    END IF;
    v_total_marks := v_total_marks + v_item.marks;

    IF v_item.question_type = 'mcq' THEN
      SELECT count(*) INTO v_opt_count FROM jsonb_array_elements(COALESCE(v_item.options, '[]'::jsonb));
      IF v_opt_count < 2 THEN
        RAISE EXCEPTION 'publish_learning_quiz: multiple choice questions require at least 2 options';
      END IF;

      v_opt_ids := '{}';
      FOR v_opt IN SELECT * FROM jsonb_to_recordset(v_item.options) AS x(id text, text text)
      LOOP
        IF length(btrim(COALESCE(v_opt.id, ''))) = 0 THEN
          RAISE EXCEPTION 'publish_learning_quiz: multiple choice option ID cannot be empty';
        END IF;
        IF length(btrim(COALESCE(v_opt.text, ''))) = 0 THEN
          RAISE EXCEPTION 'publish_learning_quiz: multiple choice option text cannot be blank';
        END IF;
        IF v_opt.id = ANY(v_opt_ids) THEN
          RAISE EXCEPTION 'publish_learning_quiz: multiple choice options must have unique IDs';
        END IF;
        v_opt_ids := array_append(v_opt_ids, v_opt.id);
      END LOOP;

      IF (v_item.answer_key->>'correct_option_id') IS NULL OR length(btrim(v_item.answer_key->>'correct_option_id')) = 0 THEN
        RAISE EXCEPTION 'publish_learning_quiz: multiple choice questions require a correct option selected';
      END IF;

      IF NOT (v_item.answer_key->>'correct_option_id' = ANY(v_opt_ids)) THEN
        RAISE EXCEPTION 'publish_learning_quiz: correct option ID does not match any valid choice';
      END IF;

    ELSIF v_item.question_type = 'true_false' THEN
      IF (v_item.answer_key->'correct') IS NULL OR jsonb_typeof(v_item.answer_key->'correct') <> 'boolean' THEN
        RAISE EXCEPTION 'publish_learning_quiz: true/false questions require a boolean correct answer';
      END IF;

    ELSIF v_item.question_type = 'matching' THEN
      SELECT count(*) INTO v_pairs_count FROM jsonb_array_elements(COALESCE(v_item.answer_key->'correct_pairs', '[]'::jsonb));
      IF v_pairs_count < 2 THEN
        RAISE EXCEPTION 'publish_learning_quiz: matching questions require at least 2 pairs';
      END IF;

      v_left_texts := '{}';
      FOR v_pair IN SELECT * FROM jsonb_to_recordset(v_item.answer_key->'correct_pairs') AS x("left" text, "right" text)
      LOOP
        IF length(btrim(COALESCE(v_pair."left", ''))) = 0 OR length(btrim(COALESCE(v_pair."right", ''))) = 0 THEN
          RAISE EXCEPTION 'publish_learning_quiz: matching pairs cannot contain blank terms';
        END IF;
        IF lower(btrim(v_pair."left")) = ANY(v_left_texts) THEN
          RAISE EXCEPTION 'publish_learning_quiz: matching pairs must have unique left items';
        END IF;
        v_left_texts := array_append(v_left_texts, lower(btrim(v_pair."left")));
      END LOOP;

    ELSIF v_item.question_type = 'short_answer' THEN
      SELECT count(*) INTO v_acc_count
      FROM jsonb_array_elements_text(COALESCE(v_item.answer_key->'accepted', '[]'::jsonb)) a
      WHERE length(btrim(a)) > 0;

      IF v_acc_count < 1 THEN
        RAISE EXCEPTION 'publish_learning_quiz: short answer questions require at least one non-blank accepted answer';
      END IF;

      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(COALESCE(v_item.answer_key->'accepted', '[]'::jsonb)) a
        WHERE length(btrim(a)) = 0
      ) THEN
        RAISE EXCEPTION 'publish_learning_quiz: short answer accepted list cannot contain blank entries';
      END IF;
    END IF;
  END LOOP;

  IF v_quiz.pass_mark IS NOT NULL THEN
    IF v_quiz.pass_mark <= 0 OR v_quiz.pass_mark > v_total_marks THEN
      RAISE EXCEPTION 'publish_learning_quiz: pass mark must be greater than 0 and not exceed total marks (%)', v_total_marks;
    END IF;
  END IF;

  IF v_quiz.time_limit_seconds IS NOT NULL AND v_quiz.time_limit_seconds <= 0 THEN
    RAISE EXCEPTION 'publish_learning_quiz: time limit must be greater than zero';
  END IF;

  UPDATE public.learning_quizzes
  SET is_published = true,
      status = 'published',
      updated_at = now()
  WHERE id = p_quiz_id;
END;
$$;

-- ── 12. Update start_learning_quiz_attempt (Common Quiz Advisory Lock) ────────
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
  v_time_secs INT;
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

  -- Common quiz lock coordinates authoring, publishing and attempt starting
  PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || p_quiz_id::text));
  PERFORM pg_advisory_xact_lock(hashtext('quiz_attempt_' || p_quiz_id::text || '_' || v_student::text));

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz not found';
  END IF;

  -- 1. Enforce publication status
  IF NOT (v_quiz.is_published AND v_quiz.status = 'published') THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz is not published';
  END IF;

  -- 2. Enforce learner eligibility
  IF NOT (
    (v_quiz.class_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.student_enrolments se
      WHERE se.student_id = v_student
        AND se.class_id = v_quiz.class_id
        AND se.status = 'active'
        AND se.school_id = v_quiz.school_id
        AND (v_quiz.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = v_quiz.stream_id)
    ))
    OR
    (v_quiz.online_offering_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.online_enrolments oe
      WHERE oe.student_id = v_student
        AND oe.offering_id = v_quiz.online_offering_id
        AND oe.status = 'active'
    ))
    OR
    (v_quiz.teaching_sequence_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.teaching_sequences ts
      JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
      JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
      JOIN public.student_enrolments se ON se.class_id = sow.class_id
      WHERE ts.id = v_quiz.teaching_sequence_id
        AND se.student_id = v_student
        AND se.status = 'active'
    ))
  ) THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: learner is not eligible for this quiz';
  END IF;

  -- 3. Weak-network resume: if a draft attempt is already active, resume it without extending timer
  SELECT id INTO v_id FROM public.learning_quiz_attempts
  WHERE quiz_id = p_quiz_id AND student_id = v_student AND state = 'draft'
  ORDER BY attempt_no DESC LIMIT 1;
  IF FOUND THEN
    RETURN v_id;
  END IF;

  SELECT COUNT(*) INTO v_n FROM public.learning_quiz_attempts
  WHERE quiz_id = p_quiz_id AND student_id = v_student;

  IF v_quiz.allow_retakes IS FALSE AND v_n >= 1 THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: retakes are not allowed for this quiz';
  END IF;
  IF v_quiz.max_attempts IS NOT NULL AND v_n >= v_quiz.max_attempts THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: maximum attempts reached (%)', v_quiz.max_attempts;
  END IF;

  v_time_secs := v_quiz.time_limit_seconds;

  INSERT INTO public.learning_quiz_attempts (
    quiz_id, student_id, attempt_no, state, answers,
    started_at, expires_at, school_id
  ) VALUES (
    p_quiz_id,
    v_student,
    v_n + 1,
    'draft',
    '{}'::jsonb,
    now(),
    CASE WHEN v_time_secs IS NOT NULL AND v_time_secs > 0
      THEN now() + (v_time_secs || ' seconds')::interval
      ELSE NULL END,
    v_quiz.school_id
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ── 13. Update submit_learning_quiz_attempt (Lock & Session Setting) ──────────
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
  v_score NUMERIC;
  v_max NUMERIC;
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

  -- 1. AUTHORIZE CALLER FIRST BEFORE RETURNING ANY IDEMPOTENT DATA
  v_is_owner := EXISTS (
    SELECT 1 FROM public.students s
    JOIN public.people p ON p.id = s.person_id
    WHERE s.id = v_attempt.student_id AND p.auth_user_id = auth.uid()
  );
  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = v_attempt.quiz_id;
  v_is_staff := public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher');
  IF NOT (v_is_owner OR v_is_staff) THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: only the attempt owner or staff may submit';
  END IF;

  -- Acquire common quiz lock
  PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || v_quiz.id::text));

  -- 2. Idempotent return: if already scored, return the EXACT result for this attempt
  IF v_attempt.state = 'scored' THEN
    SELECT id INTO v_result_id FROM public.learning_results
    WHERE attempt_id = p_attempt_id;

    IF v_result_id IS NULL THEN
      SELECT id INTO v_result_id FROM public.learning_results
      WHERE quiz_id = v_attempt.quiz_id
        AND student_id = v_attempt.student_id
        AND feedback LIKE '%attempt #' || v_attempt.attempt_no || '%'
      ORDER BY created_at DESC LIMIT 1;
    END IF;

    IF v_result_id IS NULL THEN
      RAISE EXCEPTION 'INTEGRITY_ERROR: Scored attempt has no associated learning result';
    END IF;

    RETURN v_result_id;
  END IF;

  IF v_quiz.allow_retakes IS FALSE AND v_attempt.attempt_no > 1 THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: retakes are not allowed';
  END IF;
  IF v_attempt.expires_at IS NOT NULL AND now() > v_attempt.expires_at + interval '5 minutes' THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: time limit exceeded';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'question_id', qi.question_id::text,
    'question_type', q.question_type,
    'answer_key', q.answer_key,
    'marks', qi.marks
  )), '[]'::jsonb) INTO v_items
  FROM public.learning_quiz_items qi
  JOIN public.learning_quiz_questions q ON q.id = qi.question_id
  WHERE qi.quiz_id = v_attempt.quiz_id AND qi.is_active;

  v_result := public.score_quiz_answers(v_items, COALESCE(p_answers, v_attempt.answers));
  v_score := (v_result->>'score')::numeric;
  v_max := (v_result->>'max_score')::numeric;

  -- Set session flag so trigger allows transitioning to scored with scores
  PERFORM set_config('soma.submitting_attempt', 'true', true);

  UPDATE public.learning_quiz_attempts
  SET answers = COALESCE(p_answers, answers),
      state = 'scored',
      auto_score_breakdown = v_result->'breakdown',
      score = v_score,
      max_score = v_max,
      submitted_at = now(),
      updated_at = now()
  WHERE id = p_attempt_id;

  INSERT INTO public.learning_results (
    school_id, student_id, learning_activity_id, quiz_id, attempt_id, result_source,
    score, max_score, feedback, rubric_marks, marked_by, marked_at
  ) VALUES (
    v_quiz.school_id,
    v_attempt.student_id,
    v_quiz.learning_activity_id,
    v_quiz.id,
    p_attempt_id,
    'quiz',
    v_score,
    v_max,
    CASE
      WHEN v_quiz.release_results_at IS NOT NULL AND now() < v_quiz.release_results_at
        THEN 'Submitted — results release at ' || v_quiz.release_results_at
      ELSE v_quiz.title || ' — Quiz score (attempt #' || v_attempt.attempt_no || ')'
    END,
    CASE
      WHEN v_quiz.release_results_at IS NOT NULL AND now() < v_quiz.release_results_at THEN NULL
      ELSE v_result->'breakdown'
    END,
    COALESCE(
      (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1),
      (SELECT person_id FROM public.students WHERE id = v_attempt.student_id)
    ),
    now()
  )
  RETURNING id INTO v_result_id;

  RETURN v_result_id;
END;
$$;

COMMIT;
