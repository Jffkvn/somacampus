-- Closing a hand-in summary (20261023000001); rolled back. Sarah teaches Year 5 Mathematics.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE v_quiz UUID; v_n INT; v_msg TEXT;
BEGIN
  SELECT id INTO v_quiz FROM public.learning_quizzes WHERE title ILIKE 'Times tables%' AND is_published ORDER BY created_at DESC LIMIT 1;
  IF v_quiz IS NULL THEN RAISE EXCEPTION 'Test quiz not found'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'teacher@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.close_quiz_summary(v_quiz, TRUE);
  SELECT cardinality(follow_up_student_ids) INTO v_n FROM public.quiz_summary_reviews WHERE quiz_id = v_quiz;
  INSERT INTO proof VALUES ('Done keeps the pupils who did not hand in', v_n > 0);
  PERFORM public.finish_quiz_follow_up(v_quiz);
  INSERT INTO proof SELECT 'follow-up marked done', follow_up_done_at IS NOT NULL FROM public.quiz_summary_reviews WHERE quiz_id = v_quiz;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'david.m@graceschool.ac.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.quiz_summary_reviews;
  INSERT INTO proof VALUES ('another teacher cannot see it', v_n = 0);
  BEGIN PERFORM public.close_quiz_summary(v_quiz, TRUE); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof VALUES ('a teacher of another subject cannot keep its pupils', v_msg LIKE 'Only a teacher of this class%');
  RESET ROLE;
END $$;
SELECT * FROM proof;
ROLLBACK;
