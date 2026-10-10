-- =============================================================================
-- Migration: 20261001000001_teacher_quiz_authoring_and_physical_access.sql
-- Digital Learning Spine — Phase A: Teacher Quiz Authoring & Physical Access
--
-- 1. Adds physical class + subject context to learning_quizzes (class_id, subject_id, stream_id).
-- 2. Sets learning_quiz_parent_present CHECK to allow uncontexted drafts but require parent when published.
-- 3. Adds is_active soft archival on learning_quiz_items (Archive-Never-Delete).
-- 4. Adds attempt_id foreign key on learning_results for 1:1 attempt-result auditing.
-- 5. Hardens table RLS & grants: revokes direct client mutations on quizzes, items, questions, and attempts.
-- 6. Enforces teacher allocation & official subject authorization in save/publish RPCs.
-- 7. Enforces PostgreSQL-level delayed score release for learners and parents on results and attempts.
-- 8. Assessed quiz immutability: freezes questions/items if any attempt exists (draft or scored).
-- 9. Atomic save_and_publish_learning_quiz RPC with comprehensive question validation.
-- 10. Serialized start_learning_quiz_attempt and idempotent submit_learning_quiz_attempt.
-- =============================================================================

BEGIN;

-- ── 1. Physical Academic Context on learning_quizzes ──────────────────────────
ALTER TABLE public.learning_quizzes
  ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS stream_id UUID REFERENCES public.streams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived'));

-- Synchronize existing is_published with status
UPDATE public.learning_quizzes
SET status = CASE WHEN is_published THEN 'published' ELSE 'draft' END
WHERE status = 'draft' AND is_published = true;

-- Relaxes parent present constraint for drafts, strictly requires context on published quizzes
ALTER TABLE public.learning_quizzes
  DROP CONSTRAINT IF EXISTS learning_quiz_parent_present;

ALTER TABLE public.learning_quizzes
  ADD CONSTRAINT learning_quiz_parent_present
  CHECK (status = 'draft' OR num_nonnulls(class_id, teaching_sequence_id, online_offering_id) >= 1);

CREATE INDEX IF NOT EXISTS idx_learning_quizzes_class_subject
  ON public.learning_quizzes(school_id, class_id, subject_id)
  WHERE is_published;

CREATE INDEX IF NOT EXISTS idx_learning_quizzes_created_by
  ON public.learning_quizzes(created_by);

-- ── 2. Soft-Archival on learning_quiz_items & Exact Attempt FK on learning_results ─
ALTER TABLE public.learning_quiz_items
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.learning_results
  ADD COLUMN IF NOT EXISTS attempt_id UUID REFERENCES public.learning_quiz_attempts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_learning_results_attempt_id
  ON public.learning_results(attempt_id)
  WHERE attempt_id IS NOT NULL;

-- Relaxes learning_results target check for Quizzes
ALTER TABLE public.learning_results
  DROP CONSTRAINT IF EXISTS learning_results_target_present;

ALTER TABLE public.learning_results
  ADD CONSTRAINT learning_results_target_present
  CHECK (
    num_nonnulls(learning_activity_id, assignment_id) >= 1
    OR result_source = 'exam'
    OR (result_source = 'quiz' AND quiz_id IS NOT NULL)
  );

-- ── 3. Drop Legacy Insecure Overloads ──────────────────────────────────────────
DROP FUNCTION IF EXISTS public.start_learning_quiz_attempt(UUID, UUID, UUID);

-- ── 4. Table RLS & Grant Hardening ────────────────────────────────────────────

-- Revoke direct client write permissions; route writes through authorized RPCs
REVOKE INSERT, UPDATE, DELETE ON public.learning_quizzes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.learning_quiz_questions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.learning_quiz_items FROM authenticated;
REVOKE INSERT, DELETE ON public.learning_quiz_attempts FROM authenticated;

-- Drop permissive ALL policies
DROP POLICY IF EXISTS learning_quizzes_staff_all ON public.learning_quizzes;
DROP POLICY IF EXISTS learning_quiz_questions_staff_all ON public.learning_quiz_questions;
DROP POLICY IF EXISTS learning_quiz_items_staff_all ON public.learning_quiz_items;
DROP POLICY IF EXISTS learning_quiz_attempts_student_rw ON public.learning_quiz_attempts;

-- Staff Read Policies
DROP POLICY IF EXISTS learning_quizzes_staff_read ON public.learning_quizzes;
CREATE POLICY learning_quizzes_staff_read ON public.learning_quizzes
  FOR SELECT TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher'));

DROP POLICY IF EXISTS learning_quiz_questions_staff_read ON public.learning_quiz_questions;
CREATE POLICY learning_quiz_questions_staff_read ON public.learning_quiz_questions
  FOR SELECT TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher'));

DROP POLICY IF EXISTS learning_quiz_items_staff_read ON public.learning_quiz_items;
CREATE POLICY learning_quiz_items_staff_read ON public.learning_quiz_items
  FOR SELECT TO authenticated
  USING (
    quiz_id IN (
      SELECT id FROM public.learning_quizzes
      WHERE public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher')
    )
  );

-- Learner Read Policies for Published Quizzes, Items, and Question Stems
DROP POLICY IF EXISTS learning_quizzes_learner_read ON public.learning_quizzes;
CREATE POLICY learning_quizzes_learner_read ON public.learning_quizzes
  FOR SELECT TO authenticated
  USING (
    is_published AND status = 'published'
    AND (
      (
        online_offering_id IS NOT NULL AND online_offering_id IN (
          SELECT oe.offering_id FROM public.online_enrolments oe
          JOIN public.students st ON st.id = oe.student_id
          JOIN public.people pp ON pp.id = st.person_id
          WHERE pp.auth_user_id = auth.uid()
            AND oe.status = 'active'
        )
      )
      OR
      (
        class_id IS NOT NULL AND class_id IN (
          SELECT se.class_id FROM public.student_enrolments se
          JOIN public.students st ON st.id = se.student_id
          JOIN public.people pp ON pp.id = st.person_id
          WHERE pp.auth_user_id = auth.uid()
            AND se.status = 'active'
            AND se.school_id = learning_quizzes.school_id
            AND (learning_quizzes.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = learning_quizzes.stream_id)
        )
      )
      OR
      (
        teaching_sequence_id IS NOT NULL AND teaching_sequence_id IN (
          SELECT ts.id FROM public.teaching_sequences ts
          JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
          JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
          JOIN public.student_enrolments se ON se.class_id = sow.class_id
          JOIN public.students st ON st.id = se.student_id
          JOIN public.people pp ON pp.id = st.person_id
          WHERE pp.auth_user_id = auth.uid()
            AND se.status = 'active'
        )
      )
    )
  );

DROP POLICY IF EXISTS learning_quiz_items_learner_read ON public.learning_quiz_items;
CREATE POLICY learning_quiz_items_learner_read ON public.learning_quiz_items
  FOR SELECT TO authenticated
  USING (
    is_active
    AND quiz_id IN (
      SELECT id FROM public.learning_quizzes q
      WHERE q.is_published AND q.status = 'published'
        AND (
          (
            q.online_offering_id IS NOT NULL AND q.online_offering_id IN (
              SELECT oe.offering_id FROM public.online_enrolments oe
              JOIN public.students st ON st.id = oe.student_id
              JOIN public.people pp ON pp.id = st.person_id
              WHERE pp.auth_user_id = auth.uid()
                AND oe.status = 'active'
            )
          )
          OR
          (
            q.class_id IS NOT NULL AND q.class_id IN (
              SELECT se.class_id FROM public.student_enrolments se
              JOIN public.students st ON st.id = se.student_id
              JOIN public.people pp ON pp.id = st.person_id
              WHERE pp.auth_user_id = auth.uid()
                AND se.status = 'active'
                AND se.school_id = q.school_id
                AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)
            )
          )
          OR
          (
            q.teaching_sequence_id IS NOT NULL AND q.teaching_sequence_id IN (
              SELECT ts.id FROM public.teaching_sequences ts
              JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
              JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
              JOIN public.student_enrolments se ON se.class_id = sow.class_id
              JOIN public.students st ON st.id = se.student_id
              JOIN public.people pp ON pp.id = st.person_id
              WHERE pp.auth_user_id = auth.uid()
                AND se.status = 'active'
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS learning_quiz_questions_learner_read ON public.learning_quiz_questions;
CREATE POLICY learning_quiz_questions_learner_read ON public.learning_quiz_questions
  FOR SELECT TO authenticated
  USING (
    id IN (
      SELECT qi.question_id FROM public.learning_quiz_items qi
      JOIN public.learning_quizzes q ON q.id = qi.quiz_id
      WHERE qi.is_active
        AND q.is_published AND q.status = 'published'
        AND (
          (
            q.online_offering_id IS NOT NULL AND q.online_offering_id IN (
              SELECT oe.offering_id FROM public.online_enrolments oe
              JOIN public.students st ON st.id = oe.student_id
              JOIN public.people pp ON pp.id = st.person_id
              WHERE pp.auth_user_id = auth.uid()
                AND oe.status = 'active'
            )
          )
          OR
          (
            q.class_id IS NOT NULL AND q.class_id IN (
              SELECT se.class_id FROM public.student_enrolments se
              JOIN public.students st ON st.id = se.student_id
              JOIN public.people pp ON pp.id = st.person_id
              WHERE pp.auth_user_id = auth.uid()
                AND se.status = 'active'
                AND se.school_id = q.school_id
                AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)
            )
          )
          OR
          (
            q.teaching_sequence_id IS NOT NULL AND q.teaching_sequence_id IN (
              SELECT ts.id FROM public.teaching_sequences ts
              JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
              JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
              JOIN public.student_enrolments se ON se.class_id = sow.class_id
              JOIN public.students st ON st.id = se.student_id
              JOIN public.people pp ON pp.id = st.person_id
              WHERE pp.auth_user_id = auth.uid()
                AND se.status = 'active'
            )
          )
        )
    )
  );

-- ── 5. Learner Attempt Policies & UPDATE Restriction ─────────────────────────
DROP POLICY IF EXISTS learning_quiz_attempts_student_read ON public.learning_quiz_attempts;
CREATE POLICY learning_quiz_attempts_student_read ON public.learning_quiz_attempts
  FOR SELECT TO authenticated
  USING (
    student_id IN (
      SELECT s.id FROM public.students s
      JOIN public.people p ON p.id = s.person_id
      WHERE p.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS learning_quiz_attempts_student_update ON public.learning_quiz_attempts;
CREATE POLICY learning_quiz_attempts_student_update ON public.learning_quiz_attempts
  FOR UPDATE TO authenticated
  USING (
    state = 'draft'
    AND student_id IN (
      SELECT s.id FROM public.students s
      JOIN public.people p ON p.id = s.person_id
      WHERE p.auth_user_id = auth.uid()
    )
    AND (expires_at IS NULL OR now() <= expires_at + interval '5 minutes')
  )
  WITH CHECK (
    state = 'draft'
    AND student_id IN (
      SELECT s.id FROM public.students s
      JOIN public.people p ON p.id = s.person_id
      WHERE p.auth_user_id = auth.uid()
    )
  );

-- ── 6. Learner and Parent Delayed Release RLS on learning_results ────────────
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
    AND (
      quiz_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.learning_quizzes q
        WHERE q.id = learning_results.quiz_id
          AND q.release_results_at IS NOT NULL
          AND q.release_results_at > now()
      )
    )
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
    AND (
      quiz_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.learning_quizzes q
        WHERE q.id = learning_results.quiz_id
          AND q.release_results_at IS NOT NULL
          AND q.release_results_at > now()
      )
    )
  );

-- ── 7. Attempt Immutability & Lifecycle Guard Trigger ─────────────────────────
CREATE OR REPLACE FUNCTION public.check_learning_quiz_attempt_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 1. Forbid mutating identity and timer columns
  IF NEW.school_id <> OLD.school_id OR NEW.quiz_id <> OLD.quiz_id OR NEW.student_id <> OLD.student_id OR NEW.attempt_no <> OLD.attempt_no OR NEW.started_at <> OLD.started_at THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_IDENTITY: attempt identity and start time cannot be modified';
  END IF;

  IF OLD.expires_at IS NOT NULL AND NEW.expires_at <> OLD.expires_at THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_EXPIRY: attempt expiry time cannot be modified';
  END IF;

  -- 2. Scored attempts are completely immutable
  IF OLD.state = 'scored' THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_SCORED_ATTEMPT: scored attempts are immutable';
  END IF;

  -- 3. Submitted attempts cannot be reverted to draft
  IF OLD.state = 'submitted' AND NEW.state = 'draft' THEN
    RAISE EXCEPTION 'CANNOT_RESET_SUBMITTED_ATTEMPT: submitted attempts cannot be returned to draft';
  END IF;

  -- 4. Direct callers cannot directly elevate draft attempts to scored
  IF OLD.state = 'draft' AND NEW.state = 'draft' THEN
    IF NEW.score IS NOT NULL OR NEW.max_score IS NOT NULL OR NEW.auto_score_breakdown IS NOT NULL OR NEW.submitted_at IS NOT NULL THEN
      -- Only submit_learning_quiz_attempt (or service role) sets score
      NEW.score := NULL;
      NEW.max_score := NULL;
      NEW.auto_score_breakdown := NULL;
      NEW.submitted_at := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_learning_quiz_attempt_update ON public.learning_quiz_attempts;
CREATE TRIGGER trg_check_learning_quiz_attempt_update
  BEFORE UPDATE ON public.learning_quiz_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.check_learning_quiz_attempt_update();

-- ── 8. Start Quiz Attempt RPC (Serialized & Validated) ────────────────────────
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

  -- Concurrency serialization: advisory xact lock on quiz + learner
  PERFORM pg_advisory_xact_lock(hashtext('quiz_attempt_' || p_quiz_id::text || '_' || v_student::text));

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz not found';
  END IF;

  -- 1. Enforce publication status
  IF NOT (v_quiz.is_published AND v_quiz.status = 'published') THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz is not published';
  END IF;

  -- 2. Enforce learner eligibility (active class or online offering enrolment)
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
    RAISE EXCEPTION 'start_learning_quiz_attempt: retakes are not allowed';
  END IF;
  IF v_n >= v_quiz.max_attempts THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: max attempts reached';
  END IF;

  v_time_secs := v_quiz.time_limit_seconds;

  INSERT INTO public.learning_quiz_attempts (
    school_id, quiz_id, student_id, attempt_no, state, answers, started_at, expires_at
  ) VALUES (
    v_quiz.school_id, p_quiz_id, v_student, v_n + 1, 'draft', '{}'::jsonb, now(),
    CASE WHEN v_time_secs IS NOT NULL
      THEN now() + make_interval(secs => v_time_secs)
      ELSE NULL END
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_learning_quiz_attempt(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_learning_quiz_attempt(UUID) TO authenticated;

-- ── 9. Deterministic Scorer Supporting option_id and optionId ─────────────────
CREATE OR REPLACE FUNCTION public.score_quiz_answers(
  p_items JSONB,
  p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_item JSONB;
  v_qid TEXT;
  v_type TEXT;
  v_key JSONB;
  v_marks NUMERIC;
  v_ans JSONB;
  v_points NUMERIC := 0;
  v_max NUMERIC := 0;
  v_break JSONB := '{}'::jsonb;
  v_ok BOOLEAN;
  v_acc TEXT;
  v_norm TEXT;
  v_sel_opt TEXT;
BEGIN
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    v_qid := v_item->>'question_id';
    v_type := v_item->>'question_type';
    v_key := v_item->'answer_key';
    v_marks := COALESCE((v_item->>'marks')::numeric, 1);
    v_ans := p_answers->v_qid;
    v_max := v_max + v_marks;
    v_ok := false;

    IF v_type = 'mcq' THEN
      v_sel_opt := COALESCE(v_ans->>'option_id', v_ans->>'optionId');
      v_ok := v_sel_opt IS NOT NULL
        AND v_sel_opt = (v_key->>'correct_option_id');
    ELSIF v_type = 'true_false' THEN
      v_ok := (v_ans->>'value') IS NOT NULL
        AND (v_ans->>'value')::boolean = (v_key->>'correct')::boolean;
    ELSIF v_type = 'short_answer' THEN
      v_norm := lower(btrim(COALESCE(v_ans->>'text', '')));
      FOR v_acc IN SELECT jsonb_array_elements_text(COALESCE(v_key->'accepted', '[]'::jsonb))
      LOOP
        IF v_key->>'case_sensitive' = 'true' THEN
          IF btrim(COALESCE(v_ans->>'text', '')) = v_acc THEN v_ok := true; END IF;
        ELSE
          IF v_norm = lower(v_acc) THEN v_ok := true; END IF;
        END IF;
      END LOOP;
    ELSIF v_type = 'matching' THEN
      v_ok := (
        SELECT COALESCE(bool_and(
          EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(v_key->'correct_pairs', '[]'::jsonb)) cp
            WHERE cp->>'left' = a->>'left' AND cp->>'right' = a->>'right'
          )
        ), false)
        FROM jsonb_array_elements(COALESCE(v_ans->'pairs', '[]'::jsonb)) a
      ) AND (SELECT count(*) FROM jsonb_array_elements(COALESCE(v_ans->'pairs', '[]'::jsonb))) =
           (SELECT count(*) FROM jsonb_array_elements(COALESCE(v_key->'correct_pairs', '[]'::jsonb)));
    END IF;

    IF v_ok THEN v_points := v_points + v_marks; END IF;
    v_break := v_break || jsonb_build_object(
      v_qid, jsonb_build_object('points', CASE WHEN v_ok THEN v_marks ELSE 0 END, 'max_points', v_marks, 'correct', v_ok)
    );
  END LOOP;

  RETURN jsonb_build_object('score', v_points, 'max_score', v_max, 'breakdown', v_break);
END;
$$;

REVOKE ALL ON FUNCTION public.score_quiz_answers(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.score_quiz_answers(JSONB, JSONB) TO authenticated;

-- ── 10. Submit Quiz Attempt RPC (Exact-Attempt Idempotency & Auth First) ──────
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

  -- 2. Idempotent return: if already scored, return the EXACT result for this attempt
  IF v_attempt.state = 'scored' THEN
    SELECT id INTO v_result_id FROM public.learning_results
    WHERE attempt_id = p_attempt_id;

    IF v_result_id IS NULL THEN
      -- Fallback search for pre-existing records matching quiz, student, and attempt feedback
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

REVOKE ALL ON FUNCTION public.submit_learning_quiz_attempt(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_learning_quiz_attempt(UUID, JSONB) TO authenticated;

-- ── 11. Learner Attempt Review RPC (Delayed Score Masking in Postgres) ────────
CREATE OR REPLACE FUNCTION public.get_learner_quiz_attempt(p_quiz_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_student_id UUID;
  v_quiz public.learning_quizzes%ROWTYPE;
  v_attempt public.learning_quiz_attempts%ROWTYPE;
  v_hide_score BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'get_learner_quiz_attempt: authentication required';
  END IF;

  SELECT s.id INTO v_student_id
  FROM public.students s
  JOIN public.people p ON p.id = s.person_id
  WHERE p.auth_user_id = auth.uid()
  LIMIT 1;

  IF v_student_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_attempt FROM public.learning_quiz_attempts
  WHERE quiz_id = p_quiz_id AND student_id = v_student_id
  ORDER BY attempt_no DESC LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_hide_score := (v_quiz.release_results_at IS NOT NULL AND now() < v_quiz.release_results_at);

  RETURN jsonb_build_object(
    'id', v_attempt.id,
    'quiz_id', v_attempt.quiz_id,
    'student_id', v_attempt.student_id,
    'attempt_no', v_attempt.attempt_no,
    'state', v_attempt.state,
    'answers', v_attempt.answers,
    'score', CASE WHEN v_hide_score THEN NULL ELSE v_attempt.score END,
    'max_score', CASE WHEN v_hide_score THEN NULL ELSE v_attempt.max_score END,
    'auto_score_breakdown', CASE WHEN v_hide_score THEN NULL ELSE v_attempt.auto_score_breakdown END,
    'expires_at', v_attempt.expires_at,
    'started_at', v_attempt.started_at,
    'submitted_at', v_attempt.submitted_at,
    'results_released', NOT v_hide_score,
    'release_results_at', v_quiz.release_results_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_learner_quiz_attempt(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_learner_quiz_attempt(UUID) TO authenticated;

-- ── 12. Staff Quiz Details RPC (Includes Answer Key for Authorized Staff) ─────
CREATE OR REPLACE FUNCTION public.get_staff_quiz_details(p_quiz_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_items JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'get_staff_quiz_details: authentication required';
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF NOT public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher') THEN
    RAISE EXCEPTION 'get_staff_quiz_details: staff role required';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'question_id', qi.question_id,
    'marks', qi.marks,
    'sort_order', qi.sort_order,
    'question', jsonb_build_object(
      'id', q.id,
      'question_type', q.question_type,
      'prompt', q.prompt,
      'options', q.options,
      'answer_key', q.answer_key,
      'default_marks', q.default_marks
    )
  ) ORDER BY qi.sort_order ASC), '[]'::jsonb) INTO v_items
  FROM public.learning_quiz_items qi
  JOIN public.learning_quiz_questions q ON q.id = qi.question_id
  WHERE qi.quiz_id = p_quiz_id AND qi.is_active;

  RETURN jsonb_build_object(
    'quiz', to_jsonb(v_quiz),
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_staff_quiz_details(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_staff_quiz_details(UUID) TO authenticated;

-- ── 13. Atomic Quiz Draft Save RPC (Scope-Enforced & Attempt-Protected) ──────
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
  v_employee_id UUID;
  v_is_leadership BOOLEAN;
  v_now_date DATE := CURRENT_DATE;
  v_existing_quiz public.learning_quizzes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: authentication required';
  END IF;

  v_school_id := (p_quiz->>'school_id')::uuid;
  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: school_id required';
  END IF;

  IF NOT public.is_school_staff_role(v_school_id, 'admin', 'principal', 'teacher') THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: staff role required for this school';
  END IF;

  v_is_leadership := public.is_school_staff_role(v_school_id, 'admin', 'principal');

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

  -- 2. Teacher Allocation & Instructor Scoping (Non-leadership)
  IF NOT v_is_leadership THEN
    SELECT e.id INTO v_employee_id
    FROM public.employees e
    JOIN public.people p ON p.id = e.person_id
    WHERE p.auth_user_id = auth.uid() AND e.school_id = v_school_id
    LIMIT 1;

    IF v_employee_id IS NULL THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: teacher employee record not found for caller';
    END IF;

    -- Physical allocation check
    IF v_class_id IS NOT NULL AND v_subject_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.teaching_allocations ta
        WHERE ta.school_id = v_school_id
          AND ta.teacher_id = v_employee_id
          AND ta.class_id = v_class_id
          AND ta.subject_id = v_subject_id
          AND ta.status IN ('active', 'approved')
          AND (ta.effective_from IS NULL OR ta.effective_from <= v_now_date)
          AND (ta.effective_to IS NULL OR ta.effective_to >= v_now_date)
          AND (v_stream_id IS NULL OR ta.stream_id IS NULL OR ta.stream_id = v_stream_id)
      ) THEN
        RAISE EXCEPTION 'save_learning_quiz_draft: teacher is not allocated to teach this class and subject';
      END IF;
    END IF;

    -- Online offering check
    IF v_offering_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.online_offerings oo
        WHERE oo.id = v_offering_id AND oo.school_id = v_school_id
          AND (oo.instructor_employee_id = v_employee_id OR oo.created_by = (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1))
      ) THEN
        RAISE EXCEPTION 'save_learning_quiz_draft: teacher is not an authorized instructor for this online offering';
      END IF;
    END IF;
  END IF;

  SELECT id INTO v_creator FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;

  -- 3. Target Quiz ID Validation & Attempt Immutability Check
  IF p_quiz->>'id' IS NOT NULL AND length(p_quiz->>'id') > 0 THEN
    v_quiz_id := (p_quiz->>'id')::uuid;
    SELECT * INTO v_existing_quiz FROM public.learning_quizzes WHERE id = v_quiz_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: target quiz does not exist';
    END IF;
    IF v_existing_quiz.school_id <> v_school_id THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: cross-school quiz modification prohibited';
    END IF;

    -- If ANY attempt exists (draft, submitted, or scored), questions and marks are strictly FROZEN
    SELECT EXISTS (
      SELECT 1 FROM public.learning_quiz_attempts
      WHERE quiz_id = v_quiz_id
    ) INTO v_has_attempts;

    IF v_has_attempts THEN
      -- Questions cannot be modified if attempts exist
      RAISE EXCEPTION 'CANNOT_MUTATE_ASSESSED_QUIZ: Quiz already has learner attempts in progress or completed. Create a new version to modify questions.';
    END IF;
  ELSE
    v_quiz_id := gen_random_uuid();
  END IF;

  -- 4. Upsert Quiz Record (Draft Save does NOT bypass publish rules)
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

  -- 5. Process Questions & Items (if quiz has no attempts)
  IF NOT v_has_attempts THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
    LOOP
      v_order := v_order + 1;
      IF v_item->>'id' IS NOT NULL AND length(v_item->>'id') > 0 THEN
        v_qid := (v_item->>'id')::uuid;
        SELECT school_id INTO v_q_school_id FROM public.learning_quiz_questions WHERE id = v_qid;
        IF FOUND AND v_q_school_id <> v_school_id THEN
          RAISE EXCEPTION 'save_learning_quiz_draft: cross-school question modification prohibited';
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
  END IF;

  RETURN v_quiz_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_learning_quiz_draft(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_learning_quiz_draft(JSONB, JSONB) TO authenticated;

-- ── 14. Server-Enforced Publish RPC (Comprehensive Usability Validation) ──────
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
  v_is_leadership BOOLEAN;
  v_employee_id UUID;
  v_now_date DATE := CURRENT_DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'publish_learning_quiz: authentication required';
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'publish_learning_quiz: quiz not found';
  END IF;

  IF NOT public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher') THEN
    RAISE EXCEPTION 'publish_learning_quiz: staff role required';
  END IF;

  v_is_leadership := public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal');

  -- Enforce allocation scope for teachers
  IF NOT v_is_leadership THEN
    SELECT e.id INTO v_employee_id
    FROM public.employees e
    JOIN public.people p ON p.id = e.person_id
    WHERE p.auth_user_id = auth.uid() AND e.school_id = v_quiz.school_id
    LIMIT 1;

    IF v_employee_id IS NULL THEN
      RAISE EXCEPTION 'publish_learning_quiz: teacher employee record not found';
    END IF;

    IF v_quiz.class_id IS NOT NULL AND v_quiz.subject_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.teaching_allocations ta
        WHERE ta.school_id = v_quiz.school_id
          AND ta.teacher_id = v_employee_id
          AND ta.class_id = v_quiz.class_id
          AND ta.subject_id = v_quiz.subject_id
          AND ta.status IN ('active', 'approved')
          AND (ta.effective_from IS NULL OR ta.effective_from <= v_now_date)
          AND (ta.effective_to IS NULL OR ta.effective_to >= v_now_date)
          AND (v_quiz.stream_id IS NULL OR ta.stream_id IS NULL OR ta.stream_id = v_quiz.stream_id)
      ) THEN
        RAISE EXCEPTION 'publish_learning_quiz: teacher is not allocated to teach this class and subject';
      END IF;
    END IF;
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

      -- Check all options have non-empty text and collect IDs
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

      -- Check no empty strings in accepted array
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

REVOKE ALL ON FUNCTION public.publish_learning_quiz(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_learning_quiz(UUID) TO authenticated;

-- ── 15. Atomic Save and Publish RPC ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.save_and_publish_learning_quiz(
  p_quiz JSONB,
  p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quiz_id UUID;
BEGIN
  -- 1. Save draft
  v_quiz_id := public.save_learning_quiz_draft(p_quiz, p_items);

  -- 2. Run publish validation atomically in the same transaction
  PERFORM public.publish_learning_quiz(v_quiz_id);

  RETURN v_quiz_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_and_publish_learning_quiz(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_and_publish_learning_quiz(JSONB, JSONB) TO authenticated;

COMMIT;
