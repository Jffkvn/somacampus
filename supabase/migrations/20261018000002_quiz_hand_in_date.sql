-- Online quizzes are homework (owner decision 18 October 2026): each quiz gets a hand-in date,
-- shown to teachers in Homework and to pupils with the quiz. Set by a teacher of that class and
-- subject, or by the principal or admin, through set_learning_quiz_due_date.

ALTER TABLE public.learning_quizzes ADD COLUMN IF NOT EXISTS due_date DATE;

CREATE OR REPLACE FUNCTION public.set_learning_quiz_due_date(p_quiz_id UUID, p_due_date DATE)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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
    RAISE EXCEPTION 'Only a teacher of this class and subject can change the hand-in date.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.learning_quizzes SET due_date = p_due_date, updated_at = now() WHERE id = p_quiz_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_learning_quiz_due_date(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_learning_quiz_due_date(UUID, DATE) TO authenticated;
