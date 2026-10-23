-- Closing a hand-in summary on Today (owner, 23 October 2026).
-- A teacher taps Done on a quiz's summary: it stays closed on every device. They can keep the pupils
-- who did not hand in on their To do list until they mark that follow-up done.

CREATE TABLE IF NOT EXISTS public.quiz_summary_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  quiz_id UUID NOT NULL REFERENCES public.learning_quizzes(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  follow_up_student_ids UUID[] NOT NULL DEFAULT '{}',
  follow_up_done_at TIMESTAMPTZ,
  UNIQUE (quiz_id, employee_id)
);
COMMENT ON TABLE public.quiz_summary_reviews IS
  'A teacher closed a quiz hand-in summary on Today; optional follow-up of pupils who did not hand in.';
CREATE INDEX IF NOT EXISTS idx_quiz_summary_reviews_employee ON public.quiz_summary_reviews (employee_id);

ALTER TABLE public.quiz_summary_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS quiz_summary_reviews_own_read ON public.quiz_summary_reviews;
CREATE POLICY quiz_summary_reviews_own_read ON public.quiz_summary_reviews
  FOR SELECT TO authenticated
  USING (employee_id IN (SELECT public.my_employee_ids()));
REVOKE ALL ON public.quiz_summary_reviews FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.quiz_summary_reviews FROM authenticated;
GRANT SELECT ON public.quiz_summary_reviews TO authenticated;

-- Done on the summary; p_follow_up keeps the pupils who did not hand in on the To do list.
CREATE OR REPLACE FUNCTION public.close_quiz_summary(p_quiz_id UUID, p_follow_up BOOLEAN DEFAULT FALSE)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  q public.learning_quizzes%ROWTYPE;
  v_employee UUID;
  v_missing UUID[] := '{}';
BEGIN
  SELECT * INTO q FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found.' USING ERRCODE = '22023';
  END IF;
  v_employee := public.current_employee_id_for_school(q.school_id);
  IF v_employee IS NULL THEN
    RAISE EXCEPTION 'Your staff record was not found at this school.' USING ERRCODE = '42501';
  END IF;
  IF p_follow_up THEN
    -- The same check and pupils as the summary itself.
    SELECT COALESCE(array_agg((p->>'studentId')::uuid), '{}') INTO v_missing
    FROM jsonb_array_elements(public.quiz_class_summary(p_quiz_id) -> 'pupils') p
    WHERE p->>'score' IS NULL;
  END IF;
  INSERT INTO public.quiz_summary_reviews (school_id, quiz_id, employee_id, follow_up_student_ids)
  VALUES (q.school_id, q.id, v_employee, v_missing)
  ON CONFLICT (quiz_id, employee_id) DO UPDATE
    SET closed_at = now(), follow_up_student_ids = EXCLUDED.follow_up_student_ids, follow_up_done_at = NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.close_quiz_summary(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_quiz_summary(UUID, BOOLEAN) TO authenticated;

-- The follow-up is done (the teacher has spoken to the pupils or their parents).
CREATE OR REPLACE FUNCTION public.finish_quiz_follow_up(p_quiz_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.quiz_summary_reviews r SET follow_up_done_at = now()
  WHERE r.quiz_id = p_quiz_id AND r.employee_id IN (SELECT public.my_employee_ids());
END;
$$;
REVOKE ALL ON FUNCTION public.finish_quiz_follow_up(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finish_quiz_follow_up(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
