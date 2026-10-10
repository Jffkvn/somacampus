-- 20261001000005_phase_a_closure_hardening.sql
-- Comprehensive hardening for Phase A closure findings C1–C6:
-- C1: Published quiz draft update validation (forbids corrupting published questions)
-- C2: Incompatible context rejection & target-quiz authorization in write RPCs
-- C3: Exact matching scorer bijection (rejects duplicate left terms, missing terms, wrong terms)
-- C4: Exact submitted attempt retrieval in get_learner_quiz_attempt
-- C5: Complete Copy-on-Write for shared questions across all quizzes
-- C6: Restrict draft attempt mutations to (answers, updated_at) at both SQL GRANT and TRIGGER layers

-- ── 1. Update is_teacher_authorized_for_quiz_context ──────────────────────────
-- Forbids incompatible context combinations (e.g. physical class + online offering simultaneously).
-- Validates that stream and teaching sequence strictly belong to the specified class/subject.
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

  -- 1. Disallow conflicting / mixed contexts: A quiz is EITHER physical class OR online offering.
  IF (p_class_id IS NOT NULL OR p_subject_id IS NOT NULL OR p_stream_id IS NOT NULL)
     AND p_online_offering_id IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  -- 2. Must supply at least one valid context
  IF p_class_id IS NULL AND p_online_offering_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 3. Leadership retains school-wide authoring & governance rights
  IF public.is_school_staff_role(p_school_id, 'admin', 'principal') THEN
    -- Even for leadership, validate stream school & class ownership if supplied
    IF p_class_id IS NOT NULL AND p_stream_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.streams s
        WHERE s.id = p_stream_id AND s.class_id = p_class_id AND s.school_id = p_school_id
      ) THEN
        RETURN FALSE;
      END IF;
    END IF;

    -- Validate teaching sequence ownership if supplied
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

    RETURN TRUE;
  END IF;

  -- 4. Non-leadership must have teacher staff role in this school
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

  -- 5. Physical Class Context Validation
  IF p_class_id IS NOT NULL AND p_subject_id IS NOT NULL THEN
    -- Must have an active official appointment (not revoked)
    IF NOT public.is_active_official_subject(p_school_id, v_employee_id, p_subject_id) THEN
      RETURN FALSE;
    END IF;

    -- Validate stream ownership if supplied
    IF p_stream_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.streams s
        WHERE s.id = p_stream_id AND s.class_id = p_class_id AND s.school_id = p_school_id
      ) THEN
        RETURN FALSE;
      END IF;
    END IF;

    -- Validate teaching sequence ownership if supplied
    IF p_teaching_sequence_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.teaching_sequences ts
        JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
        JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
        WHERE ts.id = p_teaching_sequence_id
          AND sow.school_id = p_school_id
          AND sow.class_id = p_class_id
          AND sow.subject_id = p_subject_id
      ) THEN
        RETURN FALSE;
      END IF;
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

  -- 6. Online Offering Context Validation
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

-- ── 2. Update save_learning_quiz_draft ────────────────────────────────────────
-- Authorizes existing target quiz, validates published mutations, and enforces
-- complete Copy-on-Write for shared questions across any quizzes.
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
  v_sort INT := 1;
  v_active_item_ids UUID[] := '{}';
  v_is_leadership BOOLEAN;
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

  -- Validate stream belongs to the class
  IF v_stream_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.streams WHERE id = v_stream_id AND class_id = v_class_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: stream does not belong to specified class';
    END IF;
  END IF;

  -- Validate teaching sequence belongs to class and subject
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

  -- Validate learning activity belongs to school
  IF v_activity_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.learning_activities WHERE id = v_activity_id AND school_id = v_school_id) THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: activity does not belong to specified school';
    END IF;
  END IF;

  -- Determine effective publication status
  v_is_published := COALESCE(v_existing_quiz.is_published, FALSE);
  v_status := COALESCE(v_existing_quiz.status, 'draft');

  -- C1 ENFORCEMENT: If quiz is currently published, any in-place question update MUST satisfy full publication validation
  IF v_is_published OR v_status = 'published' THEN
    IF jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
      RAISE EXCEPTION 'save_learning_quiz_draft: published quiz must have at least one question';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_qtype := v_item->>'question_type';
      IF coalesce(trim(v_item->>'prompt'), '') = '' THEN
        RAISE EXCEPTION 'save_learning_quiz_draft: published quiz questions require non-empty prompt';
      END IF;
      IF coalesce((v_item->>'marks')::numeric, 0) <= 0 THEN
        RAISE EXCEPTION 'save_learning_quiz_draft: published quiz questions require marks greater than zero';
      END IF;

      IF v_qtype = 'mcq' THEN
        IF jsonb_array_length(coalesce(v_item->'options', '[]'::jsonb)) < 2 THEN
          RAISE EXCEPTION 'save_learning_quiz_draft: multiple choice questions require at least 2 options';
        END IF;
        IF coalesce(v_item->'answer_key'->>'correct_option_id', '') = '' THEN
          RAISE EXCEPTION 'save_learning_quiz_draft: multiple choice questions require a correct option selected';
        END IF;
      ELSIF v_qtype = 'true_false' THEN
        IF v_item->'answer_key'->'correct_value' IS NULL THEN
          RAISE EXCEPTION 'save_learning_quiz_draft: true/false questions require a correct value selected';
        END IF;
      ELSIF v_qtype = 'matching' THEN
        IF jsonb_array_length(coalesce(v_item->'answer_key'->'correct_pairs', '[]'::jsonb)) = 0 THEN
          RAISE EXCEPTION 'save_learning_quiz_draft: matching questions require at least one matched pair';
        END IF;
      END IF;
    END LOOP;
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

      -- C5 ENFORCEMENT: Complete Copy-on-Write for shared questions across any quizzes
      -- If the question exists and is referenced by any other quiz, OR belongs to an assessed quiz, fork it!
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

      -- Soft-archive or upsert quiz item using natural primary key (quiz_id, question_id)
      INSERT INTO public.learning_quiz_items (
        quiz_id, question_id, marks, sort_order, is_active
      ) VALUES (
        v_quiz_id, v_qid,
        COALESCE((v_item->>'marks')::INT, 1),
        v_sort,
        TRUE
      )
      ON CONFLICT (quiz_id, question_id) DO UPDATE SET
        marks = EXCLUDED.marks,
        sort_order = EXCLUDED.sort_order,
        is_active = TRUE;

      v_active_item_ids := array_append(v_active_item_ids, v_qid);
      v_sort := v_sort + 1;
    END LOOP;

    -- Soft-archive items omitted from this update
    UPDATE public.learning_quiz_items
    SET is_active = FALSE
    WHERE quiz_id = v_quiz_id AND NOT (question_id = ANY(v_active_item_ids));
  END IF;

  RETURN v_quiz_id;
END;
$$;

-- ── 3. Update score_quiz_answers (C3 Bijection Scorer) ────────────────────────
-- Enforces exact matching pair bijection: count equality, unique left terms,
-- and every key pair present.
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
  v_marks INT;
  v_ans JSONB;
  v_key JSONB;
  v_score INT := 0;
  v_max_score INT := 0;
  v_breakdown JSONB := '{}'::jsonb;
  v_item_score INT;
  v_correct BOOLEAN;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('score', 0, 'max_score', 0, 'breakdown', '{}'::jsonb);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qid := v_item->>'question_id';
    v_qtype := v_item->>'question_type';
    v_marks := COALESCE((v_item->>'marks')::INT, 1);
    v_key := COALESCE(v_item->'answer_key', '{}'::jsonb);
    v_ans := p_answers->v_qid;

    v_max_score := v_max_score + v_marks;
    v_item_score := 0;
    v_correct := FALSE;

    IF v_ans IS NOT NULL THEN
      IF v_qtype = 'mcq' THEN
        DECLARE
          v_chosen TEXT := COALESCE(v_ans->>'optionId', v_ans->>'option_id');
        BEGIN
          IF v_chosen IS NOT NULL AND v_chosen = (v_key->>'correct_option_id') THEN
            v_correct := TRUE;
            v_item_score := v_marks;
          END IF;
        END;

      ELSIF v_qtype = 'true_false' THEN
        IF (v_ans->>'value')::BOOLEAN = (v_key->>'correct_value')::BOOLEAN THEN
          v_correct := TRUE;
          v_item_score := v_marks;
        END IF;

      ELSIF v_qtype = 'short_answer' THEN
        DECLARE
          v_given TEXT := lower(trim(COALESCE(v_ans->>'text', '')));
          v_expected TEXT := lower(trim(COALESCE(v_key->>'expected_text', '')));
          v_accept JSONB := v_key->'acceptable_variants';
          v_variant JSONB;
          v_matched BOOLEAN := FALSE;
        BEGIN
          IF v_given <> '' THEN
            IF v_given = v_expected THEN
              v_matched := TRUE;
            ELSIF v_accept IS NOT NULL THEN
              FOR v_variant IN SELECT * FROM jsonb_array_elements(v_accept)
              LOOP
                IF v_given = lower(trim(v_variant#>>'{}')) THEN
                  v_matched := TRUE;
                  EXIT;
                END IF;
              END LOOP;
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

-- ── 4. Update get_learner_quiz_attempt (C4 Exact Attempt ID Support) ──────────
CREATE OR REPLACE FUNCTION public.get_learner_quiz_attempt(
  p_quiz_id UUID,
  p_attempt_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id UUID;
  v_attempt public.learning_quiz_attempts%ROWTYPE;
  v_quiz public.learning_quizzes%ROWTYPE;
  v_results_released BOOLEAN;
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

  -- Load either the exact requested attempt or the latest attempt for this quiz
  IF p_attempt_id IS NOT NULL THEN
    SELECT * INTO v_attempt
    FROM public.learning_quiz_attempts
    WHERE id = p_attempt_id AND student_id = v_student_id;
  ELSE
    SELECT * INTO v_attempt
    FROM public.learning_quiz_attempts
    WHERE quiz_id = p_quiz_id AND student_id = v_student_id
    ORDER BY attempt_no DESC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = v_attempt.quiz_id;
  v_results_released := public.is_quiz_result_released(v_quiz.id);

  RETURN jsonb_build_object(
    'id', v_attempt.id,
    'quiz_id', v_attempt.quiz_id,
    'student_id', v_attempt.student_id,
    'attempt_no', v_attempt.attempt_no,
    'state', v_attempt.state,
    'answers', v_attempt.answers,
    'started_at', v_attempt.started_at,
    'submitted_at', v_attempt.submitted_at,
    'expires_at', v_attempt.expires_at,
    'max_score', CASE WHEN v_results_released THEN v_attempt.max_score ELSE NULL END,
    'score', CASE WHEN v_results_released THEN v_attempt.score ELSE NULL END,
    'auto_score_breakdown', CASE WHEN v_results_released THEN v_attempt.auto_score_breakdown ELSE NULL END,
    'results_released', v_results_released,
    'created_at', v_attempt.created_at,
    'updated_at', v_attempt.updated_at
  );
END;
$$;

-- ── 5. Restrict Attempt UPDATE Permissions (C6 SQL Grant & Trigger) ───────────
-- Revoke whole-table UPDATE from authenticated callers.
-- Authenticated users may ONLY update answers and updated_at on draft attempts.
REVOKE UPDATE ON public.learning_quiz_attempts FROM authenticated;
GRANT UPDATE (answers, updated_at) ON public.learning_quiz_attempts TO authenticated;

-- Hardened trigger guard: prevents mutating any column other than answers & updated_at during draft
CREATE OR REPLACE FUNCTION public.check_learning_quiz_attempt_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 1. Identity columns are strictly immutable
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.quiz_id IS DISTINCT FROM OLD.quiz_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.attempt_no IS DISTINCT FROM OLD.attempt_no
     OR NEW.started_at IS DISTINCT FROM OLD.started_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_IDENTITY: attempt identity and creation time cannot be modified';
  END IF;

  -- 2. Expiry timestamp is strictly immutable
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

  -- 5. Draft state: only answers and updated_at can be mutated
  IF OLD.state = 'draft' AND NEW.state = 'draft' THEN
    IF NEW.score IS DISTINCT FROM OLD.score
       OR NEW.max_score IS DISTINCT FROM OLD.max_score
       OR NEW.auto_score_breakdown IS DISTINCT FROM OLD.auto_score_breakdown
       OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
      RAISE EXCEPTION 'CANNOT_MUTATE_PROTECTED_ATTEMPT_FIELDS: only answers and updated_at can be modified during draft';
    END IF;
  END IF;

  -- 6. State transitions from draft to submitted/scored must go through submit_learning_quiz_attempt
  IF OLD.state = 'draft' AND NEW.state IS DISTINCT FROM OLD.state THEN
    IF current_setting('soma.submitting_attempt', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'CANNOT_MUTATE_ATTEMPT_STATE: state transitions must occur through submit_learning_quiz_attempt';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
