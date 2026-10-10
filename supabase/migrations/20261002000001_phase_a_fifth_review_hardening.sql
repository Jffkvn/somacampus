-- ==============================================================================
-- Migration: 20261002000001_phase_a_fifth_review_hardening.sql
-- Description: Comprehensive resolution for Codex Fifth Review (2 October 2026):
--   F1: Canonical answer-key contract across editor, publisher, validator and scorers;
--       short-answer case sensitivity; fractional NUMERIC(6,2) marks persistence & scoring.
--   F3: Strict school-ownership validation across all academic references (class, subject,
--       stream, online offering, teaching sequence) and question IDs (protecting foreign bank questions).
--   F4: Complete, shared publication validation rules between initial publication and
--       in-place updates to published quizzes.
-- ==============================================================================

BEGIN;

-- ── 1. Shared Publication Validator for Quiz Payload Items ─────────────────────
-- Validates every question's completeness and constraints against the canonical schema.
CREATE OR REPLACE FUNCTION public.validate_learning_quiz_payload_items(p_items JSONB)
RETURNS VOID
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_item JSONB;
  v_qtype TEXT;
  v_marks NUMERIC;
  v_prompt TEXT;
  v_opt JSONB;
  v_opt_ids TEXT[];
  v_opt_id TEXT;
  v_opt_text TEXT;
  v_correct_opt_id TEXT;
  v_pairs JSONB;
  v_pair JSONB;
  v_left_texts TEXT[];
  v_left TEXT;
  v_right TEXT;
  v_accepted JSONB;
  v_acc_val JSONB;
  v_acc_count INT;
  v_has_blank_acc BOOLEAN;
  v_tf_val JSONB;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'validate_learning_quiz: quiz must contain at least one question';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtype := COALESCE(v_item->>'question_type', 'mcq');
    v_prompt := btrim(COALESCE(v_item->>'prompt', ''));
    v_marks := (v_item->>'marks')::NUMERIC;

    IF length(v_prompt) = 0 THEN
      RAISE EXCEPTION 'validate_learning_quiz: question prompt cannot be empty';
    END IF;

    IF v_marks IS NULL OR v_marks <= 0 THEN
      RAISE EXCEPTION 'validate_learning_quiz: question marks must be positive';
    END IF;

    IF v_qtype = 'mcq' THEN
      IF v_item->'options' IS NULL OR jsonb_array_length(v_item->'options') < 2 THEN
        RAISE EXCEPTION 'validate_learning_quiz: multiple choice questions require at least 2 options';
      END IF;

      v_opt_ids := '{}';
      FOR v_opt IN SELECT * FROM jsonb_array_elements(v_item->'options')
      LOOP
        v_opt_id := btrim(COALESCE(v_opt->>'id', ''));
        v_opt_text := btrim(COALESCE(v_opt->>'text', ''));

        IF length(v_opt_id) = 0 THEN
          RAISE EXCEPTION 'validate_learning_quiz: multiple choice option ID cannot be empty';
        END IF;

        IF length(v_opt_text) = 0 THEN
          RAISE EXCEPTION 'validate_learning_quiz: multiple choice option text cannot be blank';
        END IF;

        IF v_opt_id = ANY(v_opt_ids) THEN
          RAISE EXCEPTION 'validate_learning_quiz: multiple choice options must have unique IDs';
        END IF;
        v_opt_ids := array_append(v_opt_ids, v_opt_id);
      END LOOP;

      v_correct_opt_id := btrim(COALESCE(v_item->'answer_key'->>'correct_option_id', v_item->'answer_key'->>'correctOptionId', ''));
      IF length(v_correct_opt_id) = 0 THEN
        RAISE EXCEPTION 'validate_learning_quiz: multiple choice questions require a correct option selected';
      END IF;

      IF NOT (v_correct_opt_id = ANY(v_opt_ids)) THEN
        RAISE EXCEPTION 'validate_learning_quiz: correct option ID does not match any valid choice';
      END IF;

    ELSIF v_qtype = 'true_false' THEN
      v_tf_val := COALESCE(v_item->'answer_key'->'correct', v_item->'answer_key'->'correct_value');
      IF v_tf_val IS NULL OR jsonb_typeof(v_tf_val) <> 'boolean' THEN
        RAISE EXCEPTION 'validate_learning_quiz: true/false questions require a boolean correct answer';
      END IF;

    ELSIF v_qtype = 'matching' THEN
      v_pairs := COALESCE(v_item->'answer_key'->'correct_pairs', '[]'::jsonb);
      IF jsonb_array_length(v_pairs) < 2 THEN
        RAISE EXCEPTION 'validate_learning_quiz: matching questions require at least 2 pairs';
      END IF;

      v_left_texts := '{}';
      FOR v_pair IN SELECT * FROM jsonb_array_elements(v_pairs)
      LOOP
        v_left := btrim(COALESCE(v_pair->>'left', ''));
        v_right := btrim(COALESCE(v_pair->>'right', ''));

        IF length(v_left) = 0 OR length(v_right) = 0 THEN
          RAISE EXCEPTION 'validate_learning_quiz: matching pairs cannot contain blank terms';
        END IF;

        IF lower(v_left) = ANY(v_left_texts) THEN
          RAISE EXCEPTION 'validate_learning_quiz: matching pairs must have unique left items';
        END IF;
        v_left_texts := array_append(v_left_texts, lower(v_left));
      END LOOP;

    ELSIF v_qtype = 'short_answer' THEN
      v_accepted := COALESCE(v_item->'answer_key'->'accepted', '[]'::jsonb);
      v_acc_count := 0;
      v_has_blank_acc := FALSE;

      IF jsonb_typeof(v_accepted) = 'array' AND jsonb_array_length(v_accepted) > 0 THEN
        FOR v_acc_val IN SELECT * FROM jsonb_array_elements(v_accepted)
        LOOP
          IF length(btrim(COALESCE(v_acc_val#>>'{}', ''))) > 0 THEN
            v_acc_count := v_acc_count + 1;
          ELSE
            v_has_blank_acc := TRUE;
          END IF;
        END LOOP;
      END IF;

      -- Also allow compatible expected_text if accepted array is empty
      IF v_acc_count = 0 AND length(btrim(COALESCE(v_item->'answer_key'->>'expected_text', ''))) > 0 THEN
        v_acc_count := 1;
      END IF;

      IF v_acc_count < 1 THEN
        RAISE EXCEPTION 'validate_learning_quiz: short answer questions require at least one non-blank accepted answer';
      END IF;

      IF v_has_blank_acc THEN
        RAISE EXCEPTION 'validate_learning_quiz: short answer accepted list cannot contain blank entries';
      END IF;
    END IF;
  END LOOP;
END;
$$;

-- ── 2. Update is_teacher_authorized_for_quiz_context (F3 School Ownership) ─────
-- Restores strict school-ownership validation for all supplied references (class,
-- subject, stream, online offering, teaching sequence) independently of role.
-- Leadership rights stop strictly at their school; fake or foreign references return FALSE.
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
  v_now_date DATE := CURRENT_DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Disallow conflicting / mixed contexts: A quiz is EITHER physical class OR online offering.
  IF (p_class_id IS NOT NULL OR p_subject_id IS NOT NULL OR p_stream_id IS NOT NULL)
     AND p_online_offering_id IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  -- 2. Must supply at least one valid context
  IF p_class_id IS NULL AND p_online_offering_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 3. Strict school-ownership validation for all supplied academic references (APPLIES TO ALL ROLES)
  IF p_class_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.classes
      WHERE id = p_class_id AND school_id = p_school_id
    ) THEN
      RETURN FALSE;
    END IF;
  END IF;

  IF p_subject_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.subjects
      WHERE id = p_subject_id AND school_id = p_school_id
    ) THEN
      RETURN FALSE;
    END IF;
  END IF;

  IF p_online_offering_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.online_offerings
      WHERE id = p_online_offering_id AND school_id = p_school_id
    ) THEN
      RETURN FALSE;
    END IF;
  END IF;

  IF p_stream_id IS NOT NULL THEN
    IF p_class_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.streams
      WHERE id = p_stream_id AND class_id = p_class_id AND school_id = p_school_id
    ) THEN
      RETURN FALSE;
    END IF;
  END IF;

  IF p_teaching_sequence_id IS NOT NULL THEN
    IF NOT EXISTS (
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
  END IF;

  -- 4. Leadership retains school-wide authoring rights for their own verified school
  IF public.is_school_staff_role(p_school_id, 'admin', 'principal') THEN
    RETURN TRUE;
  END IF;

  -- 5. Non-leadership must have teacher staff role in this school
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

  -- 6. Physical Class Context Validation for Teacher
  IF p_class_id IS NOT NULL AND p_subject_id IS NOT NULL THEN
    -- Must have an active official appointment (not revoked)
    IF NOT public.is_active_official_subject(p_school_id, v_employee_id, p_subject_id) THEN
      RETURN FALSE;
    END IF;

    -- Must have an approved, currently active teaching allocation for this class and subject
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

  -- 7. Online Offering Context Validation for Teacher
  IF p_online_offering_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.online_offerings oo
      WHERE oo.id = p_online_offering_id
        AND oo.school_id = p_school_id
        AND (
          EXISTS (
            SELECT 1 FROM public.online_teaching_assignments ota
            JOIN public.online_teacher_engagements ote ON ote.id = ota.engagement_id
            WHERE ota.offering_id = oo.id
              AND ote.employee_id = v_employee_id
              AND ota.status = 'active'
              AND ote.status = 'active'
          )
          OR
          EXISTS (
            SELECT 1 FROM public.online_sessions os
            WHERE os.offering_id = oo.id
              AND os.teacher_id = v_employee_id
          )
        )
    ) THEN
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  RETURN FALSE;
END;
$$;

-- ── 3. Update save_learning_quiz_draft (F1, F3, F4) ───────────────────────────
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
  v_quiz_id UUID;
  v_school_id UUID;
  v_class_id UUID;
  v_subject_id UUID;
  v_stream_id UUID;
  v_offering_id UUID;
  v_seq_id UUID;
  v_activity_id UUID;
  v_is_published BOOLEAN;
  v_status TEXT;
  v_existing_quiz public.learning_quizzes%ROWTYPE;
  v_item JSONB;
  v_qid UUID;
  v_qtype TEXT;
  v_item_marks NUMERIC;
  v_sort INT := 1;
  v_active_question_ids UUID[] := '{}';
  v_is_leadership BOOLEAN;
  v_existing_q_school_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: authentication required';
  END IF;

  v_quiz_id := (p_quiz->>'id')::UUID;
  v_school_id := (p_quiz->>'school_id')::UUID;
  v_class_id := (p_quiz->>'class_id')::UUID;
  v_subject_id := (p_quiz->>'subject_id')::UUID;
  v_stream_id := (p_quiz->>'stream_id')::UUID;
  v_offering_id := (p_quiz->>'online_offering_id')::UUID;
  v_seq_id := (p_quiz->>'teaching_sequence_id')::UUID;
  v_activity_id := (p_quiz->>'learning_activity_id')::UUID;

  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'save_learning_quiz_draft: school_id is required';
  END IF;

  v_is_leadership := public.is_school_staff_role(v_school_id, 'admin', 'principal');

  -- Common quiz lock coordinates authoring, publishing and attempt starting
  IF v_quiz_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || v_quiz_id::text));
  END IF;

  -- F3: Validate school ownership of all supplied academic references (APPLIES TO ALL ROLES)
  IF v_class_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = v_class_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: class does not belong to specified school';
    END IF;
  END IF;

  IF v_subject_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: subject does not belong to specified school';
    END IF;
  END IF;

  IF v_offering_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.online_offerings WHERE id = v_offering_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: online offering does not belong to specified school';
    END IF;
  END IF;

  IF v_stream_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.streams WHERE id = v_stream_id AND class_id = v_class_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: stream does not belong to specified class';
    END IF;
  END IF;

  IF v_seq_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.teaching_sequences ts
      JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
      JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
      WHERE ts.id = v_seq_id AND sow.school_id = v_school_id AND sow.class_id = v_class_id AND sow.subject_id = v_subject_id
    ) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: sequence does not belong to specified class and subject';
    END IF;
  END IF;

  IF v_activity_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.learning_activities WHERE id = v_activity_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: activity does not belong to specified school';
    END IF;
  END IF;

  -- Verify existing quiz if updating
  IF v_quiz_id IS NOT NULL THEN
    SELECT * INTO v_existing_quiz FROM public.learning_quizzes WHERE id = v_quiz_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: quiz not found';
    END IF;

    IF v_existing_quiz.school_id <> v_school_id THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: cross-school quiz modification prohibited';
    END IF;

    -- Authorize caller for the EXISTING quiz's current context
    IF NOT v_is_leadership THEN
      IF NOT public.is_teacher_authorized_for_quiz_context(
        v_existing_quiz.school_id,
        v_existing_quiz.class_id,
        v_existing_quiz.subject_id,
        v_existing_quiz.stream_id,
        v_existing_quiz.online_offering_id,
        v_existing_quiz.teaching_sequence_id
      ) THEN
        RAISE EXCEPTION 'save_learning_quiz_draft: not authorized to modify this existing quiz';
      END IF;
    END IF;

    -- Freeze check: Once an attempt exists, question contents cannot be mutated in place
    IF EXISTS (SELECT 1 FROM public.learning_quiz_attempts WHERE quiz_id = v_quiz_id) THEN
      RAISE EXCEPTION 'CANNOT_MUTATE_ASSESSED_QUIZ: Quiz already has learner attempts in progress or completed. Create a new version to modify questions.';
    END IF;
  END IF;

  -- Authorize caller for the PROPOSED new context
  IF NOT v_is_leadership THEN
    IF NOT public.is_teacher_authorized_for_quiz_context(
      v_school_id,
      v_class_id,
      v_subject_id,
      v_stream_id,
      v_offering_id,
      v_seq_id
    ) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: teacher is not allocated to teach this class and subject';
    END IF;
  END IF;

  -- Determine effective publication status
  v_is_published := COALESCE(v_existing_quiz.is_published, FALSE);
  v_status := COALESCE(v_existing_quiz.status, 'draft');

  -- F4 & F1: If quiz is published, question updates MUST satisfy full publication validation
  IF v_is_published OR v_status = 'published' THEN
    PERFORM public.validate_learning_quiz_payload_items(p_items);
  END IF;

  IF v_quiz_id IS NULL THEN
    v_quiz_id := gen_random_uuid();
    INSERT INTO public.learning_quizzes (
      id, school_id, title, instructions, class_id, subject_id, stream_id,
      online_offering_id, teaching_sequence_id, learning_activity_id,
      pass_mark, max_attempts, time_limit_seconds, shuffle_questions,
      shuffle_options, allow_retakes, release_results_at, is_published, status
    ) VALUES (
      v_quiz_id, v_school_id, p_quiz->>'title', p_quiz->>'instructions',
      v_class_id, v_subject_id, v_stream_id, v_offering_id, v_seq_id, v_activity_id,
      (p_quiz->>'pass_mark')::INT,
      COALESCE((p_quiz->>'max_attempts')::INT, 1),
      (p_quiz->>'time_limit_seconds')::INT,
      COALESCE((p_quiz->>'shuffle_questions')::BOOLEAN, FALSE),
      COALESCE((p_quiz->>'shuffle_options')::BOOLEAN, FALSE),
      COALESCE((p_quiz->>'allow_retakes')::BOOLEAN, TRUE),
      (p_quiz->>'release_results_at')::TIMESTAMPTZ,
      FALSE,
      'draft'
    );
  ELSE
    UPDATE public.learning_quizzes SET
      title = COALESCE(p_quiz->>'title', title),
      instructions = p_quiz->>'instructions',
      class_id = v_class_id,
      subject_id = v_subject_id,
      stream_id = v_stream_id,
      online_offering_id = v_offering_id,
      teaching_sequence_id = v_seq_id,
      learning_activity_id = v_activity_id,
      pass_mark = (p_quiz->>'pass_mark')::INT,
      max_attempts = COALESCE((p_quiz->>'max_attempts')::INT, max_attempts),
      time_limit_seconds = (p_quiz->>'time_limit_seconds')::INT,
      shuffle_questions = COALESCE((p_quiz->>'shuffle_questions')::BOOLEAN, shuffle_questions),
      shuffle_options = COALESCE((p_quiz->>'shuffle_options')::BOOLEAN, shuffle_options),
      allow_retakes = COALESCE((p_quiz->>'allow_retakes')::BOOLEAN, allow_retakes),
      release_results_at = (p_quiz->>'release_results_at')::TIMESTAMPTZ,
      updated_at = now()
    WHERE id = v_quiz_id;
  END IF;

  -- Process questions and items
  IF p_items IS NOT NULL THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_qid := (v_item->>'id')::UUID;
      v_qtype := COALESCE(v_item->>'question_type', 'mcq');
      v_item_marks := COALESCE((v_item->>'marks')::NUMERIC(6,2), 1.00);

      -- F3: Question School Ownership Protection
      -- Reject foreign-school question IDs immediately; foreign bank questions cannot be overwritten
      IF v_qid IS NOT NULL THEN
        SELECT school_id INTO v_existing_q_school_id
        FROM public.learning_quiz_questions
        WHERE id = v_qid;

        IF v_existing_q_school_id IS NOT NULL AND v_existing_q_school_id <> v_school_id THEN
          RAISE EXCEPTION 'save_learning_quiz_draft: question belongs to another school';
        END IF;
      END IF;

      -- C5: Complete Copy-on-Write for shared questions across any quizzes
      -- If question exists and is referenced by any other quiz, OR belongs to an assessed quiz, fork it!
      IF v_qid IS NOT NULL THEN
        IF EXISTS (
          SELECT 1 FROM public.learning_quiz_items lqi
          WHERE lqi.question_id = v_qid
            AND (
              lqi.quiz_id <> v_quiz_id
              OR EXISTS (SELECT 1 FROM public.learning_quiz_attempts lqa WHERE lqa.quiz_id = lqi.quiz_id)
            )
        ) THEN
          v_qid := gen_random_uuid();
        END IF;
      END IF;

      IF v_qid IS NULL THEN
        v_qid := gen_random_uuid();
        INSERT INTO public.learning_quiz_questions (
          id, school_id, question_type, prompt, options, answer_key
        ) VALUES (
          v_qid, v_school_id, v_qtype,
          COALESCE(v_item->>'prompt', ''),
          COALESCE(v_item->'options', '[]'::jsonb),
          COALESCE(v_item->'answer_key', '{}'::jsonb)
        );
      ELSE
        INSERT INTO public.learning_quiz_questions (
          id, school_id, question_type, prompt, options, answer_key
        ) VALUES (
          v_qid, v_school_id, v_qtype,
          COALESCE(v_item->>'prompt', ''),
          COALESCE(v_item->'options', '[]'::jsonb),
          COALESCE(v_item->'answer_key', '{}'::jsonb)
        )
        ON CONFLICT (id) DO UPDATE SET
          prompt = EXCLUDED.prompt,
          options = EXCLUDED.options,
          answer_key = EXCLUDED.answer_key;
      END IF;

      -- F1: Upsert quiz item using natural primary key (quiz_id, question_id)
      -- Persists fractional NUMERIC(6,2) marks without integer truncating
      INSERT INTO public.learning_quiz_items (
        quiz_id, question_id, marks, sort_order, is_active
      ) VALUES (
        v_quiz_id, v_qid,
        v_item_marks,
        v_sort,
        TRUE
      )
      ON CONFLICT (quiz_id, question_id) DO UPDATE SET
        marks = EXCLUDED.marks,
        sort_order = EXCLUDED.sort_order,
        is_active = TRUE;

      v_active_question_ids := array_append(v_active_question_ids, v_qid);
      v_sort := v_sort + 1;
    END LOOP;

    -- Soft-archive items omitted from this update
    UPDATE public.learning_quiz_items
    SET is_active = FALSE
    WHERE quiz_id = v_quiz_id AND NOT (question_id = ANY(v_active_question_ids));
  END IF;

  RETURN v_quiz_id;
END;
$$;

-- ── 4. Update publish_learning_quiz (F4 Unified Completeness Validator) ────────
CREATE OR REPLACE FUNCTION public.publish_learning_quiz(p_quiz_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_items_jsonb JSONB;
  v_total_marks NUMERIC := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'publish_learning_quiz: authentication required';
  END IF;

  -- Concurrency lock coordinates publish operations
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

  -- Build JSONB array of active items to run shared complete validator
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'question_type', q.question_type,
      'prompt', q.prompt,
      'options', q.options,
      'answer_key', q.answer_key,
      'marks', qi.marks
    )
  ) INTO v_items_jsonb
  FROM public.learning_quiz_items qi
  JOIN public.learning_quiz_questions q ON q.id = qi.question_id
  WHERE qi.quiz_id = p_quiz_id AND qi.is_active;

  -- Execute shared complete publication validation
  PERFORM public.validate_learning_quiz_payload_items(v_items_jsonb);

  -- Validate pass mark against total marks
  SELECT COALESCE(SUM(qi.marks), 0) INTO v_total_marks
  FROM public.learning_quiz_items qi
  WHERE qi.quiz_id = p_quiz_id AND qi.is_active;

  IF v_quiz.pass_mark IS NOT NULL THEN
    IF v_quiz.pass_mark <= 0 OR v_quiz.pass_mark > v_total_marks THEN
      RAISE EXCEPTION 'publish_learning_quiz: pass mark must be greater than 0 and not exceed total marks (%)', v_total_marks;
    END IF;
  END IF;

  UPDATE public.learning_quizzes
  SET is_published = TRUE,
      status = 'published',
      updated_at = now()
  WHERE id = p_quiz_id;
END;
$$;

-- ── 5. Update score_quiz_answers (F1 Canonical Keys, Case Sensitivity & Marks) ──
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
  v_qtype TEXT;
  v_marks NUMERIC;
  v_ans JSONB;
  v_key JSONB;
  v_score NUMERIC := 0;
  v_max_score NUMERIC := 0;
  v_breakdown JSONB := '{}'::jsonb;
  v_item_score NUMERIC;
  v_correct BOOLEAN;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('score', 0, 'max_score', 0, 'breakdown', '{}'::jsonb);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qid := v_item->>'question_id';
    v_qtype := COALESCE(v_item->>'question_type', 'mcq');
    v_marks := COALESCE((v_item->>'marks')::NUMERIC, 1.00);
    v_key := COALESCE(v_item->'answer_key', '{}'::jsonb);
    v_ans := p_answers->v_qid;

    v_max_score := v_max_score + v_marks;
    v_item_score := 0;
    v_correct := FALSE;

    IF v_ans IS NOT NULL THEN
      IF v_qtype = 'mcq' THEN
        DECLARE
          v_chosen TEXT := COALESCE(v_ans->>'optionId', v_ans->>'option_id');
          v_expected TEXT := COALESCE(v_key->>'correct_option_id', v_key->>'correctOptionId');
        BEGIN
          IF v_chosen IS NOT NULL AND v_chosen = v_expected THEN
            v_correct := TRUE;
            v_item_score := v_marks;
          END IF;
        END;

      ELSIF v_qtype = 'true_false' THEN
        DECLARE
          v_expected_bool BOOLEAN := COALESCE((v_key->>'correct')::BOOLEAN, (v_key->>'correct_value')::BOOLEAN);
          v_given_bool BOOLEAN;
        BEGIN
          IF v_ans->>'value' IS NOT NULL THEN
            v_given_bool := (v_ans->>'value')::BOOLEAN;
            IF v_expected_bool IS NOT NULL AND v_given_bool = v_expected_bool THEN
              v_correct := TRUE;
              v_item_score := v_marks;
            END IF;
          END IF;
        END;

      ELSIF v_qtype = 'short_answer' THEN
        DECLARE
          v_case_sensitive BOOLEAN := COALESCE((v_key->>'case_sensitive')::BOOLEAN, FALSE);
          v_given TEXT := btrim(COALESCE(v_ans->>'text', ''));
          v_accepted JSONB := v_key->'accepted';
          v_variant JSONB;
          v_var_text TEXT;
          v_matched BOOLEAN := FALSE;
        BEGIN
          IF NOT v_case_sensitive THEN
            v_given := lower(v_given);
          END IF;

          IF v_given <> '' THEN
            -- Check canonical accepted array
            IF v_accepted IS NOT NULL AND jsonb_typeof(v_accepted) = 'array' THEN
              FOR v_variant IN SELECT * FROM jsonb_array_elements(v_accepted)
              LOOP
                v_var_text := btrim(COALESCE(v_variant#>>'{}', ''));
                IF NOT v_case_sensitive THEN
                  v_var_text := lower(v_var_text);
                END IF;
                IF v_given = v_var_text AND v_var_text <> '' THEN
                  v_matched := TRUE;
                  EXIT;
                END IF;
              END LOOP;
            END IF;

            -- Compatible fallback to expected_text or acceptable_variants
            IF NOT v_matched THEN
              IF v_key->>'expected_text' IS NOT NULL THEN
                v_var_text := btrim(v_key->>'expected_text');
                IF NOT v_case_sensitive THEN
                  v_var_text := lower(v_var_text);
                END IF;
                IF v_given = v_var_text AND v_var_text <> '' THEN
                  v_matched := TRUE;
                END IF;
              END IF;

              IF NOT v_matched AND v_key->'acceptable_variants' IS NOT NULL THEN
                FOR v_variant IN SELECT * FROM jsonb_array_elements(v_key->'acceptable_variants')
                LOOP
                  v_var_text := btrim(COALESCE(v_variant#>>'{}', ''));
                  IF NOT v_case_sensitive THEN
                    v_var_text := lower(v_var_text);
                  END IF;
                  IF v_given = v_var_text AND v_var_text <> '' THEN
                    v_matched := TRUE;
                    EXIT;
                  END IF;
                END LOOP;
              END IF;
            END IF;
          END IF;

          IF v_matched THEN
            v_correct := TRUE;
            v_item_score := v_marks;
          END IF;
        END;

      ELSIF v_qtype = 'matching' THEN
        -- Exact bijection matching algorithm:
        -- 1. Number of submitted pairs equals number of key pairs
        -- 2. Number of unique left terms equals key pairs (no duplicate left terms)
        -- 3. Every submitted pair matches a distinct key pair
        DECLARE
          v_key_pairs JSONB := COALESCE(v_key->'correct_pairs', '[]'::jsonb);
          v_user_pairs JSONB := COALESCE(v_ans->'pairs', '[]'::jsonb);
          v_key_cnt INT := jsonb_array_length(v_key_pairs);
          v_user_cnt INT := jsonb_array_length(v_user_pairs);
          v_unique_left_cnt INT := 0;
          v_match_cnt INT := 0;
        BEGIN
          IF v_key_cnt > 0 AND v_user_cnt = v_key_cnt THEN
            SELECT count(DISTINCT p->>'left') INTO v_unique_left_cnt
            FROM jsonb_array_elements(v_user_pairs) p;

            IF v_unique_left_cnt = v_key_cnt THEN
              SELECT count(*) INTO v_match_cnt
              FROM jsonb_array_elements(v_user_pairs) up
              WHERE EXISTS (
                SELECT 1 FROM jsonb_array_elements(v_key_pairs) kp
                WHERE kp->>'left' = up->>'left' AND kp->>'right' = up->>'right'
              );

              IF v_match_cnt = v_key_cnt THEN
                v_correct := TRUE;
                v_item_score := v_marks;
              END IF;
            END IF;
          END IF;
        END;
      END IF;
    END IF;

    v_score := v_score + v_item_score;
    v_breakdown := v_breakdown || jsonb_build_object(
      v_qid, jsonb_build_object(
        'awarded', v_item_score,
        'max', v_marks,
        'correct', v_correct
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'score', v_score,
    'max_score', v_max_score,
    'breakdown', v_breakdown
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_learning_quiz_payload_items(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_learning_quiz_payload_items(JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.is_teacher_authorized_for_quiz_context(UUID, UUID, UUID, UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_teacher_authorized_for_quiz_context(UUID, UUID, UUID, UUID, UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.save_learning_quiz_draft(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_learning_quiz_draft(JSONB, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.publish_learning_quiz(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_learning_quiz(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.score_quiz_answers(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.score_quiz_answers(JSONB, JSONB) TO authenticated;

COMMIT;
