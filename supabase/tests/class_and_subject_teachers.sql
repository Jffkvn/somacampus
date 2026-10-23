-- Class and subject teachers on the stream page (20261021000002); rolled back.
-- Uses the test school: Sarah (TCH-001) is class teacher of Year 5 Blue and teaches its Mathematics;
-- James (TCH-004) teaches Year 2 and Global Perspectives in Years 4–6; David (TCH-002) Science in Years 4–6.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;

DO $$
DECLARE
  g CONSTANT UUID := '22222222-2222-2222-2222-222222222222';
  v_principal UUID; v_sarah_user UUID;
  v_sarah UUID; v_james UUID; v_david UUID; v_joan UUID;
  v_y5 UUID; v_y5_blue UUID; v_y5_green UUID; v_y2 UUID; v_y2_blue UUID;
  v_math UUID; v_sci UUID;
  v_msg TEXT; v_id UUID; v_n INT;
BEGIN
  SELECT auth_user_id INTO v_principal FROM public.people WHERE lower(email) = 'principal@somacampus.ug';
  SELECT auth_user_id INTO v_sarah_user FROM public.people WHERE lower(email) = 'teacher@somacampus.ug';
  SELECT id INTO v_sarah FROM public.employees WHERE school_id = g AND employee_number = 'TCH-001';
  SELECT id INTO v_david FROM public.employees WHERE school_id = g AND employee_number = 'TCH-002';
  SELECT id INTO v_james FROM public.employees WHERE school_id = g AND employee_number = 'TCH-004';
  SELECT id INTO v_joan FROM public.employees WHERE school_id = g AND employee_number = 'TCH-010';
  SELECT id INTO v_y5 FROM public.classes WHERE school_id = g AND name = 'Year 5';
  SELECT id INTO v_y2 FROM public.classes WHERE school_id = g AND name = 'Year 2';
  SELECT id INTO v_y5_blue FROM public.streams WHERE class_id = v_y5 AND name = 'Blue';
  SELECT id INTO v_y5_green FROM public.streams WHERE class_id = v_y5 AND name = 'Green';
  SELECT id INTO v_y2_blue FROM public.streams WHERE class_id = v_y2 AND name = 'Blue';
  SELECT id INTO v_math FROM public.subjects WHERE school_id = g AND code = 'MATH';
  SELECT id INTO v_sci FROM public.subjects WHERE school_id = g AND code = 'SCI';

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_principal, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Class teacher: Sarah already has Year 5 Blue, so she cannot also take Year 5 Green.
  BEGIN
    PERFORM public.assign_class_teacher(g, v_y5, v_y5_green, v_sarah, CURRENT_DATE);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'one class at a time, in plain words', v_msg LIKE 'Sarah Namukasa is already class teacher of Year 5 Blue.%';

  -- A class with streams needs the stream.
  BEGIN
    PERFORM public.assign_class_teacher(g, v_y5, NULL, v_joan, CURRENT_DATE);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'a class with streams asks for the stream', v_msg LIKE 'Year 5 has streams.%';

  -- Choosing Sarah again for Year 5 Blue changes nothing.
  SELECT count(*) INTO v_n FROM public.class_teachers WHERE stream_id = v_y5_blue;
  PERFORM public.assign_class_teacher(g, v_y5, v_y5_blue, v_sarah, CURRENT_DATE);
  INSERT INTO proof SELECT 'same class teacher again is a no-op', (SELECT count(*) FROM public.class_teachers WHERE stream_id = v_y5_blue) = v_n;

  -- Year 5 Green: Joan hands over to David? David is class teacher of Year 6 Blue, so refused; Joan stays.
  BEGIN
    PERFORM public.assign_class_teacher(g, v_y5, v_y5_green, v_david, CURRENT_DATE);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'a second class teacher job is refused', v_msg LIKE 'David Musoke is already class teacher of Year 6 Blue.%';

  -- Subject teacher must match the profile: David has no Year 2 Mathematics.
  BEGIN
    PERFORM public.assign_subject_teacher(v_y2, v_y2_blue, v_math, v_david);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'subject teacher must match the profile', v_msg LIKE 'David Musoke''s profile does not include Mathematics for Year 2.%';

  -- Year 5 Blue Science moves from David to... James is not ticked for Science Year 5: refused. Then "no teacher".
  PERFORM public.assign_subject_teacher(v_y5, v_y5_blue, v_sci, NULL);
  INSERT INTO proof SELECT 'no teacher closes the old one, history kept',
    NOT EXISTS (SELECT 1 FROM public.teaching_allocations WHERE stream_id = v_y5_blue AND subject_id = v_sci AND status = 'approved' AND (effective_to IS NULL OR effective_to >= CURRENT_DATE))
    AND NOT EXISTS (SELECT 1 FROM public.subject_teachers WHERE stream_id = v_y5_blue AND subject_id = v_sci AND superseded_at IS NULL)
    AND EXISTS (SELECT 1 FROM public.teaching_allocations WHERE stream_id = v_y5_blue AND subject_id = v_sci);

  -- David back on Year 5 Blue Science: approved now, the stream's subject teacher, and he can set quizzes there.
  v_id := public.assign_subject_teacher(v_y5, v_y5_blue, v_sci, v_david);
  INSERT INTO proof SELECT 'subject teacher saved as approved, in step',
    EXISTS (SELECT 1 FROM public.teaching_allocations WHERE id = v_id AND status = 'approved' AND approved_by IS NOT NULL)
    AND EXISTS (SELECT 1 FROM public.subject_teachers WHERE stream_id = v_y5_blue AND subject_id = v_sci AND teacher_id = v_david AND superseded_at IS NULL);

  -- A teacher cannot choose who teaches.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sarah_user, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.assign_subject_teacher(v_y5, v_y5_blue, v_sci, v_sarah);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'a teacher cannot choose who teaches', v_msg LIKE 'Only the principal or the school office%';
  RESET ROLE;

  -- The timetable builder path is held to the profile too.
  BEGIN
    INSERT INTO public.teaching_allocations (school_id, academic_year_id, class_id, stream_id, subject_id, teacher_id, status, effective_from)
    SELECT g, id, v_y2, v_y2_blue, v_math, v_david, 'approved', CURRENT_DATE FROM public.academic_years WHERE school_id = g AND is_current;
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'every approved assignment matches the profile', v_msg LIKE '%profile does not include Mathematics for Year 2%';
END $$;

SELECT * FROM proof;
ROLLBACK;
