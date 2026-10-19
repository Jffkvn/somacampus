-- Quiz pages were slow for pupils and parents (owner demo check, 18 October 2026): a parent's quiz
-- list took about 9 s, because each rule looked the person up through `people`, `students` and
-- `student_guardians`, whose own row checks run for every row. Same rules, worked out once per
-- query with SECURITY DEFINER lookups. The same people see the same rows.

-- Pupils: the signed-in person's own pupil records.
CREATE OR REPLACE FUNCTION public.my_own_student_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT st.id FROM public.students st JOIN public.people pp ON pp.id = st.person_id
  WHERE pp.auth_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_own_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_own_student_ids() TO authenticated;

-- Published quizzes the signed-in pupil may take (their class, online course or class plan).
CREATE OR REPLACE FUNCTION public.my_learner_quiz_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT q.id FROM public.learning_quizzes q
  WHERE q.is_published AND q.status = 'published' AND (
    (q.online_offering_id IS NOT NULL AND q.online_offering_id IN (
      SELECT oe.offering_id FROM public.online_enrolments oe
      WHERE oe.student_id IN (SELECT public.my_own_student_ids()) AND oe.status = 'active'))
    OR (q.class_id IS NOT NULL AND q.class_id IN (
      SELECT se.class_id FROM public.student_enrolments se
      WHERE se.student_id IN (SELECT public.my_own_student_ids()) AND se.status = 'active'
        AND se.school_id = q.school_id
        AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)))
    OR (q.teaching_sequence_id IS NOT NULL AND q.teaching_sequence_id IN (
      SELECT ts.id FROM public.teaching_sequences ts
      JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
      JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
      JOIN public.student_enrolments se ON se.class_id = sow.class_id
      WHERE se.student_id IN (SELECT public.my_own_student_ids()) AND se.status = 'active'))
  )
$$;
REVOKE ALL ON FUNCTION public.my_learner_quiz_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_learner_quiz_ids() TO authenticated;

-- Published quizzes for the signed-in parent's children (their class or online course).
CREATE OR REPLACE FUNCTION public.my_guardian_quiz_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT q.id FROM public.learning_quizzes q
  WHERE q.is_published AND q.status = 'published' AND (
    (q.class_id IS NOT NULL AND q.class_id IN (
      SELECT se.class_id FROM public.student_enrolments se
      WHERE se.student_id IN (SELECT public.my_child_student_ids()) AND se.status = 'active'))
    OR (q.online_offering_id IS NOT NULL AND q.online_offering_id IN (
      SELECT oe.offering_id FROM public.online_enrolments oe
      WHERE oe.student_id IN (SELECT public.my_child_student_ids()) AND oe.status = 'active'))
  )
$$;
REVOKE ALL ON FUNCTION public.my_guardian_quiz_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_guardian_quiz_ids() TO authenticated;

DROP POLICY IF EXISTS learning_quizzes_learner_read ON public.learning_quizzes;
CREATE POLICY learning_quizzes_learner_read ON public.learning_quizzes FOR SELECT TO authenticated
  USING (id IN (SELECT public.my_learner_quiz_ids()));

DROP POLICY IF EXISTS learning_quizzes_guardian_read ON public.learning_quizzes;
CREATE POLICY learning_quizzes_guardian_read ON public.learning_quizzes FOR SELECT TO authenticated
  USING (id IN (SELECT public.my_guardian_quiz_ids()));

DROP POLICY IF EXISTS learning_quiz_items_learner_read ON public.learning_quiz_items;
CREATE POLICY learning_quiz_items_learner_read ON public.learning_quiz_items FOR SELECT TO authenticated
  USING (is_active AND quiz_id IN (SELECT public.my_learner_quiz_ids()));

DROP POLICY IF EXISTS learning_results_guardian_read ON public.learning_results;
CREATE POLICY learning_results_guardian_read ON public.learning_results FOR SELECT TO authenticated
  USING (student_id IN (SELECT public.my_child_student_ids())
    AND (quiz_id IS NULL OR public.is_quiz_result_released(quiz_id)));

DROP POLICY IF EXISTS learning_results_student_read ON public.learning_results;
CREATE POLICY learning_results_student_read ON public.learning_results FOR SELECT TO authenticated
  USING (student_id IN (SELECT public.my_own_student_ids())
    AND (quiz_id IS NULL OR public.is_quiz_result_released(quiz_id)));
