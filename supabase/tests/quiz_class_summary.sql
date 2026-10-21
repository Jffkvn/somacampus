-- Quiz hand-in time and class summary (20261021000007); rolled back.
-- Uses the test school's "Fraction Practise" (Year 5, Mathematics): Sarah teaches it; David teaches Science; Florence is a parent.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE v_quiz UUID; j JSONB; v_msg TEXT;
  as_user CONSTANT TEXT := 'SELECT set_config(''request.jwt.claims'', json_build_object(''sub'', (SELECT auth_user_id FROM public.people WHERE lower(email) = %L), ''role'', ''authenticated'')::text, true)';
BEGIN
  SELECT id INTO v_quiz FROM public.learning_quizzes WHERE title ILIKE 'Fraction Practi%' AND is_published ORDER BY created_at DESC LIMIT 1;
  IF v_quiz IS NULL THEN RAISE EXCEPTION 'Test quiz not found'; END IF;

  EXECUTE format(as_user, 'teacher@somacampus.ug');
  SET LOCAL ROLE authenticated;
  j := public.quiz_class_summary(v_quiz);
  INSERT INTO proof VALUES ('teacher of the class sees the summary', (j->>'expected')::int > 0 AND (j->>'handedIn')::int >= 1 AND jsonb_array_length(j->'questions') > 0);
  INSERT INTO proof VALUES ('every pupil listed, handed in first', jsonb_array_length(j->'pupils') = (j->>'expected')::int AND (j->'pupils'->0->>'score') IS NOT NULL);
  PERFORM public.set_learning_quiz_homework_settings(v_quiz, (j->>'dueDate')::date, NULL, FALSE, NULL, TIME '06:30');
  INSERT INTO proof SELECT 'hand-in time saved', due_time = TIME '06:30' FROM public.learning_quizzes WHERE id = v_quiz;
  RESET ROLE;

  EXECUTE format(as_user, 'david.m@graceschool.ac.ug');
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.quiz_class_summary(v_quiz); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof VALUES ('a teacher of another subject is refused', v_msg LIKE 'Only a teacher of this class%');
  RESET ROLE;

  EXECUTE format(as_user, 'parent@somacampus.ug');
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.quiz_class_summary(v_quiz); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof VALUES ('a parent is refused', v_msg LIKE 'Only a teacher of this class%');
  RESET ROLE;
END $$;
SELECT * FROM proof;
ROLLBACK;
