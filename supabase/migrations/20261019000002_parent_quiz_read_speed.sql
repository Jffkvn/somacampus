-- Speed: parents' read of their children's quiz questions (20261019000001) checked each row through
-- the other tables' own rules, taking seconds. The same rule now uses two server lookups computed
-- once per request. Same people see the same rows; answer keys stay hidden (no column access).

CREATE OR REPLACE FUNCTION public.my_children_quiz_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT q.id
  FROM public.student_guardians sg
  JOIN public.people p ON p.id = sg.guardian_person_id AND p.auth_user_id = auth.uid()
  JOIN public.student_enrolments se ON se.student_id = sg.student_id AND se.status = 'active'
  JOIN public.learning_quizzes q ON q.class_id = se.class_id AND q.school_id = se.school_id
    AND q.is_published AND q.status = 'published'
    AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)
$$;
REVOKE ALL ON FUNCTION public.my_children_quiz_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_children_quiz_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_children_quiz_question_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT qi.question_id FROM public.learning_quiz_items qi
  WHERE qi.is_active AND qi.quiz_id IN (SELECT public.my_children_quiz_ids())
$$;
REVOKE ALL ON FUNCTION public.my_children_quiz_question_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_children_quiz_question_ids() TO authenticated;

DROP POLICY IF EXISTS learning_quiz_items_guardian_read ON public.learning_quiz_items;
CREATE POLICY learning_quiz_items_guardian_read ON public.learning_quiz_items FOR SELECT TO authenticated
  USING (is_active AND quiz_id IN (SELECT public.my_children_quiz_ids()));

DROP POLICY IF EXISTS learning_quiz_questions_guardian_read ON public.learning_quiz_questions;
CREATE POLICY learning_quiz_questions_guardian_read ON public.learning_quiz_questions FOR SELECT TO authenticated
  USING (id IN (SELECT public.my_children_quiz_question_ids()));
