-- Final Phase A corrections: complete shared publication contract and numeric cutoffs.
-- Save/publish bodies retain the preceding migration's ownership, locks, freeze and CoW.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE OR REPLACE FUNCTION public.validate_learning_quiz_publication(p_quiz JSONB, p_items JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total NUMERIC;
  v_pass_mark NUMERIC := (p_quiz->>'pass_mark')::NUMERIC;
BEGIN
  PERFORM public.validate_learning_quiz_payload_items(p_items);
  IF length(btrim(COALESCE(p_quiz->>'title', ''))) < 2 THEN
    RAISE EXCEPTION 'validate_learning_quiz_publication: quiz title must be at least 2 characters';
  END IF;
  IF p_quiz->>'class_id' IS NOT NULL AND p_quiz->>'subject_id' IS NULL THEN
    RAISE EXCEPTION 'validate_learning_quiz_publication: subject is required for physical class quiz';
  END IF;
  IF NOT public.is_teacher_authorized_for_quiz_context(
    (p_quiz->>'school_id')::UUID, (p_quiz->>'class_id')::UUID,
    (p_quiz->>'subject_id')::UUID, (p_quiz->>'stream_id')::UUID,
    (p_quiz->>'online_offering_id')::UUID, (p_quiz->>'teaching_sequence_id')::UUID
  ) THEN
    RAISE EXCEPTION 'validate_learning_quiz_publication: invalid or unauthorised academic context';
  END IF;
  SELECT SUM((item->>'marks')::NUMERIC) INTO v_total
  FROM jsonb_array_elements(p_items) AS item;
  IF v_pass_mark IS NOT NULL AND (v_pass_mark <= 0 OR v_pass_mark > v_total) THEN
    RAISE EXCEPTION 'validate_learning_quiz_publication: pass mark must be greater than 0 and not exceed total marks (%)', v_total;
  END IF;
END;
$$;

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
    PERFORM public.validate_learning_quiz_publication(
      p_quiz || jsonb_build_object('title', COALESCE(p_quiz->>'title', v_existing_quiz.title)),
      p_items
    );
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
      (p_quiz->>'pass_mark')::NUMERIC(6,2),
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
      pass_mark = (p_quiz->>'pass_mark')::NUMERIC(6,2),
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

CREATE OR REPLACE FUNCTION public.publish_learning_quiz(p_quiz_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_items_jsonb JSONB;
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

  -- The same metadata, context and item contract governs every published save.
  PERFORM public.validate_learning_quiz_publication(to_jsonb(v_quiz), v_items_jsonb);

  UPDATE public.learning_quizzes
  SET is_published = TRUE,
      status = 'published',
      updated_at = now()
  WHERE id = p_quiz_id;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_learning_quiz_publication(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_learning_quiz_publication(JSONB, JSONB) TO authenticated;

COMMIT;
