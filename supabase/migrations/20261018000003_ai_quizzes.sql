-- AI-made online quizzes (owner decisions, 18 October 2026).
-- 1. Answers with a short explanation are shown to the pupil after they finish, or after the
--    hand-in date if the teacher chooses. Explanations live in each question's answer_key.
-- 2. A quiz drafted with AI cannot be published until a teacher has ticked "I have checked it".
-- 3. A checked, published quiz can be reused by another teacher of the same subject and year
--    in the school. The questions are copied into a new draft for their class.

ALTER TABLE public.learning_quizzes
  ADD COLUMN IF NOT EXISTS reveal_answers TEXT NOT NULL DEFAULT 'after_finish',
  ADD COLUMN IF NOT EXISTS ai_drafted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ai_checked_by UUID,
  ADD COLUMN IF NOT EXISTS ai_checked_at TIMESTAMPTZ;
ALTER TABLE public.learning_quizzes DROP CONSTRAINT IF EXISTS learning_quizzes_reveal_answers_check;
ALTER TABLE public.learning_quizzes ADD CONSTRAINT learning_quizzes_reveal_answers_check
  CHECK (reveal_answers IN ('after_finish', 'after_due'));
ALTER TABLE public.learning_quizzes DROP CONSTRAINT IF EXISTS learning_quizzes_ai_checked_before_publish;
ALTER TABLE public.learning_quizzes ADD CONSTRAINT learning_quizzes_ai_checked_before_publish
  CHECK (NOT ((is_published OR status = 'published') AND ai_drafted AND ai_checked_at IS NULL));

-- The year of a class (3 for "Year 3", "Stage 3", "Grade 3", "P.3"); NULL for kindergarten or unknown.
CREATE OR REPLACE FUNCTION public.class_year_number(p_stage_level TEXT, p_name TEXT)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(coalesce(p_stage_level, '') || ' ' || coalesce(p_name, '')) ~ '\m(kg|kindergarten|nursery|reception|baby|middle|top class)\M' THEN NULL
    ELSE (regexp_match(lower(coalesce(p_stage_level, '') || ' ' || coalesce(p_name, '')), '(?:year|stage|grade|primary|p\.?)\s*(\d{1,2})'))[1]::INT
  END
$$;

-- Hand-in date, when answers are shown, and the AI check, in one call. Replaces set_learning_quiz_due_date.
DROP FUNCTION IF EXISTS public.set_learning_quiz_due_date(UUID, DATE);
CREATE OR REPLACE FUNCTION public.set_learning_quiz_homework_settings(
  p_quiz_id UUID,
  p_due_date DATE,
  p_reveal_answers TEXT,
  p_ai_drafted BOOLEAN,
  p_ai_checked BOOLEAN
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  q public.learning_quizzes%ROWTYPE;
BEGIN
  SELECT * INTO q FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found.' USING ERRCODE = '22023';
  END IF;
  IF NOT public.is_school_staff_role(q.school_id, 'admin', 'principal')
     AND NOT public.is_teacher_authorized_for_quiz_context(
       q.school_id, q.class_id, q.subject_id, q.stream_id, q.online_offering_id, q.teaching_sequence_id) THEN
    RAISE EXCEPTION 'Only a teacher of this class and subject can change this quiz.' USING ERRCODE = '42501';
  END IF;
  IF p_reveal_answers IS NOT NULL AND p_reveal_answers NOT IN ('after_finish', 'after_due') THEN
    RAISE EXCEPTION 'Choose when pupils see the answers.' USING ERRCODE = '22023';
  END IF;
  UPDATE public.learning_quizzes SET
    due_date = p_due_date,
    reveal_answers = COALESCE(p_reveal_answers, reveal_answers),
    -- Once drafted with AI, a quiz stays marked as such.
    ai_drafted = ai_drafted OR COALESCE(p_ai_drafted, FALSE),
    ai_checked_by = CASE WHEN p_ai_checked THEN auth.uid() WHEN p_ai_checked IS FALSE THEN NULL ELSE ai_checked_by END,
    ai_checked_at = CASE WHEN p_ai_checked THEN now() WHEN p_ai_checked IS FALSE THEN NULL ELSE ai_checked_at END,
    updated_at = now()
  WHERE id = p_quiz_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_learning_quiz_homework_settings(UUID, DATE, TEXT, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_learning_quiz_homework_settings(UUID, DATE, TEXT, BOOLEAN, BOOLEAN) TO authenticated;

-- The pupil's own answers, the right answers and the explanations, once they may see them.
CREATE OR REPLACE FUNCTION public.get_my_quiz_review(p_attempt_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  a public.learning_quiz_attempts%ROWTYPE;
  q public.learning_quizzes%ROWTYPE;
  v_student UUID;
BEGIN
  SELECT s.id INTO v_student FROM public.students s JOIN public.people p ON p.id = s.person_id
  WHERE p.auth_user_id = auth.uid() LIMIT 1;
  SELECT * INTO a FROM public.learning_quiz_attempts WHERE id = p_attempt_id;
  IF v_student IS NULL OR NOT FOUND OR a.student_id <> v_student THEN
    RAISE EXCEPTION 'This quiz attempt is not yours.' USING ERRCODE = '42501';
  END IF;
  IF a.state <> 'scored' THEN
    RETURN jsonb_build_object('available', false, 'reason', 'not_finished');
  END IF;
  SELECT * INTO q FROM public.learning_quizzes WHERE id = a.quiz_id;
  IF q.release_results_at IS NOT NULL AND now() < q.release_results_at THEN
    RETURN jsonb_build_object('available', false, 'reason', 'results_later', 'from', q.release_results_at);
  END IF;
  -- While the pupil may still try again, the answers stay hidden.
  IF q.allow_retakes AND (SELECT count(*) FROM public.learning_quiz_attempts x
      WHERE x.quiz_id = a.quiz_id AND x.student_id = a.student_id) < COALESCE(q.max_attempts, 1) THEN
    RETURN jsonb_build_object('available', false, 'reason', 'tries_left');
  END IF;
  IF q.reveal_answers = 'after_due' AND q.due_date IS NOT NULL
     AND (now() AT TIME ZONE COALESCE((SELECT timezone FROM public.schools WHERE id = q.school_id), 'Africa/Kampala'))::date <= q.due_date THEN
    RETURN jsonb_build_object('available', false, 'reason', 'after_due', 'from', q.due_date);
  END IF;
  RETURN jsonb_build_object('available', true, 'items', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'question_id', qi.question_id,
      'question_type', qq.question_type,
      'prompt', qq.prompt,
      'options', qq.options,
      'correct_option_id', qq.answer_key->'correct_option_id',
      'correct', qq.answer_key->'correct',
      'explanation', qq.answer_key->>'explanation',
      'my_answer', a.answers->(qi.question_id::text),
      'is_correct', COALESCE((a.auto_score_breakdown->(qi.question_id::text)->>'correct')::BOOLEAN, FALSE),
      'awarded', a.auto_score_breakdown->(qi.question_id::text)->'awarded',
      'marks', qi.marks
    ) ORDER BY qi.sort_order)
    FROM public.learning_quiz_items qi JOIN public.learning_quiz_questions qq ON qq.id = qi.question_id
    WHERE qi.quiz_id = a.quiz_id AND qi.is_active), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_quiz_review(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_quiz_review(UUID) TO authenticated;

-- Checked, published quizzes of the same subject and year that a teacher may reuse for this class.
CREATE OR REPLACE FUNCTION public.list_reusable_quizzes(p_class_id UUID, p_subject_id UUID)
RETURNS TABLE(quiz_id UUID, title TEXT, class_name TEXT, made_by TEXT, question_count INT, published_at TIMESTAMPTZ)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c public.classes%ROWTYPE;
  v_year INT;
BEGIN
  SELECT * INTO c FROM public.classes WHERE id = p_class_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT public.is_school_staff_role(c.school_id, 'admin', 'principal')
     AND NOT public.is_teacher_authorized_for_quiz_context(c.school_id, p_class_id, p_subject_id, NULL, NULL, NULL) THEN
    RAISE EXCEPTION 'Only a teacher of this class and subject can see quizzes to reuse.' USING ERRCODE = '42501';
  END IF;
  v_year := public.class_year_number(c.stage_level, c.name);
  IF v_year IS NULL THEN RETURN; END IF;
  RETURN QUERY
  SELECT lq.id, lq.title, oc.name,
    NULLIF(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
    (SELECT count(*)::INT FROM public.learning_quiz_items qi WHERE qi.quiz_id = lq.id AND qi.is_active),
    lq.updated_at
  FROM public.learning_quizzes lq
  JOIN public.classes oc ON oc.id = lq.class_id
  LEFT JOIN public.people p ON p.id = lq.created_by
  WHERE lq.school_id = c.school_id AND lq.subject_id = p_subject_id
    AND lq.is_published AND lq.status <> 'archived'
    AND (NOT lq.ai_drafted OR lq.ai_checked_at IS NOT NULL)
    AND public.class_year_number(oc.stage_level, oc.name) = v_year
  ORDER BY lq.updated_at DESC
  LIMIT 30;
END;
$$;
REVOKE ALL ON FUNCTION public.list_reusable_quizzes(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_reusable_quizzes(UUID, UUID) TO authenticated;

-- The questions of a reusable quiz, to copy into a new draft for the caller's class.
CREATE OR REPLACE FUNCTION public.get_reusable_quiz_questions(p_quiz_id UUID, p_class_id UUID, p_subject_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.list_reusable_quizzes(p_class_id, p_subject_id) r WHERE r.quiz_id = p_quiz_id) INTO v_ok;
  IF NOT v_ok THEN
    RAISE EXCEPTION 'This quiz cannot be reused for your class.' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'title', (SELECT title FROM public.learning_quizzes WHERE id = p_quiz_id),
    'instructions', (SELECT instructions FROM public.learning_quizzes WHERE id = p_quiz_id),
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('question_type', qq.question_type, 'prompt', qq.prompt,
        'options', qq.options, 'answer_key', qq.answer_key, 'marks', qi.marks) ORDER BY qi.sort_order)
      FROM public.learning_quiz_items qi JOIN public.learning_quiz_questions qq ON qq.id = qi.question_id
      WHERE qi.quiz_id = p_quiz_id AND qi.is_active), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.get_reusable_quiz_questions(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_reusable_quiz_questions(UUID, UUID, UUID) TO authenticated;
