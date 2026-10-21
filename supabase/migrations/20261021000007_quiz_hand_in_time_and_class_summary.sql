-- Teacher clarity (mockups: Teacher screens: clarity, 21 October 2026).
-- 1. A hand-in time as well as a day ("by Saturday 6:30 am"). NULL time = end of that day.
-- 2. quiz_class_summary: one read for the results page and the summary on Today: who it is for,
--    who handed in, scores, and how many got each question right. Only the principal, the office,
--    or a teacher of that class and subject (and stream, for a one-stream quiz) can read it.

ALTER TABLE public.learning_quizzes ADD COLUMN IF NOT EXISTS due_time TIME;
COMMENT ON COLUMN public.learning_quizzes.due_time IS 'Hand-in time on due_date, school time. NULL = end of the day.';

DROP FUNCTION IF EXISTS public.set_learning_quiz_homework_settings(UUID, DATE, TEXT, BOOLEAN, BOOLEAN);
CREATE OR REPLACE FUNCTION public.set_learning_quiz_homework_settings(
  p_quiz_id UUID,
  p_due_date DATE,
  p_reveal_answers TEXT,
  p_ai_drafted BOOLEAN,
  p_ai_checked BOOLEAN,
  p_due_time TIME DEFAULT NULL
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
  IF p_due_time IS NOT NULL AND p_due_date IS NULL THEN
    RAISE EXCEPTION 'Choose the hand-in day as well as the time.' USING ERRCODE = '22023';
  END IF;
  UPDATE public.learning_quizzes SET
    due_date = p_due_date,
    due_time = CASE WHEN p_due_date IS NULL THEN NULL ELSE p_due_time END,
    reveal_answers = COALESCE(p_reveal_answers, reveal_answers),
    -- Once drafted with AI, a quiz stays marked as such.
    ai_drafted = ai_drafted OR COALESCE(p_ai_drafted, FALSE),
    ai_checked_by = CASE WHEN p_ai_checked THEN auth.uid() WHEN p_ai_checked IS FALSE THEN NULL ELSE ai_checked_by END,
    ai_checked_at = CASE WHEN p_ai_checked THEN now() WHEN p_ai_checked IS FALSE THEN NULL ELSE ai_checked_at END,
    updated_at = now()
  WHERE id = p_quiz_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_learning_quiz_homework_settings(UUID, DATE, TEXT, BOOLEAN, BOOLEAN, TIME) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_learning_quiz_homework_settings(UUID, DATE, TEXT, BOOLEAN, BOOLEAN, TIME) TO authenticated;

CREATE OR REPLACE FUNCTION public.quiz_class_summary(p_quiz_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  q public.learning_quizzes%ROWTYPE;
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO q FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND OR q.class_id IS NULL OR q.subject_id IS NULL THEN
    RAISE EXCEPTION 'This quiz has no class.' USING ERRCODE = '22023';
  END IF;
  IF NOT public.is_school_staff_role(q.school_id, 'admin', 'principal')
     AND NOT (public.is_school_staff_role(q.school_id, 'teacher')
              AND CASE WHEN q.stream_id IS NULL THEN public.i_teach_any_stream(q.school_id, q.class_id, q.subject_id)
                       ELSE public.i_teach(q.school_id, q.class_id, q.stream_id, q.subject_id, CURRENT_DATE) END) THEN
    RAISE EXCEPTION 'Only a teacher of this class and subject can see these results.' USING ERRCODE = '42501';
  END IF;

  WITH pupils AS (
    SELECT en.student_id, p.first_name || ' ' || p.last_name AS name, s.admission_number, st.name AS stream
    FROM public.student_enrolments en
    JOIN public.students s ON s.id = en.student_id
    JOIN public.people p ON p.id = s.person_id
    LEFT JOIN public.streams st ON st.id = en.stream_id
    WHERE en.class_id = q.class_id AND en.status = 'active'
      AND (q.stream_id IS NULL OR en.stream_id = q.stream_id)
  ),
  latest AS (
    SELECT DISTINCT ON (a.student_id) a.student_id, a.score, a.max_score, a.submitted_at, a.auto_score_breakdown
    FROM public.learning_quiz_attempts a
    WHERE a.quiz_id = q.id AND a.state = 'scored'
    ORDER BY a.student_id, a.attempt_no DESC
  ),
  items AS (
    SELECT i.question_id, i.sort_order, qq.prompt,
           row_number() OVER (ORDER BY i.sort_order, i.question_id) AS number
    FROM public.learning_quiz_items i
    JOIN public.learning_quiz_questions qq ON qq.id = i.question_id
    WHERE i.quiz_id = q.id AND COALESCE(i.is_active, TRUE)
  )
  SELECT jsonb_build_object(
    'quizId', q.id,
    'title', q.title,
    'dueDate', q.due_date,
    'dueTime', q.due_time,
    'expected', (SELECT count(*) FROM pupils),
    'handedIn', (SELECT count(*) FROM latest l JOIN pupils p ON p.student_id = l.student_id),
    'averageScore', (SELECT round(avg(l.score), 1) FROM latest l JOIN pupils p ON p.student_id = l.student_id),
    'maxScore', (SELECT max(l.max_score) FROM latest l),
    'questions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'number', it.number,
        'questionId', it.question_id,
        'prompt', it.prompt,
        'answered', (SELECT count(*) FROM latest l JOIN pupils p ON p.student_id = l.student_id
                     WHERE l.auto_score_breakdown ? it.question_id::text),
        'correct', (SELECT count(*) FROM latest l JOIN pupils p ON p.student_id = l.student_id
                    WHERE (l.auto_score_breakdown -> it.question_id::text ->> 'correct')::boolean IS TRUE)
      ) ORDER BY it.number) FROM items it), '[]'::jsonb),
    'pupils', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'studentId', p.student_id,
        'name', p.name,
        'admissionNumber', p.admission_number,
        'stream', p.stream,
        'score', l.score,
        'maxScore', l.max_score,
        'submittedAt', l.submitted_at
      ) ORDER BY (l.student_id IS NULL), p.name) FROM pupils p LEFT JOIN latest l ON l.student_id = p.student_id), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.quiz_class_summary(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_class_summary(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
