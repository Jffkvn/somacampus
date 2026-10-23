-- A teacher's work follows who teaches what (20261021000003); rolled back.
-- Test school: Sarah (TCH-001) teaches Mathematics and English in Year 4 Blue, Year 5 Blue and Green,
-- Year 6 Blue. Amari is in Year 5 Blue.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;

DO $$
DECLARE
  g CONSTANT UUID := '22222222-2222-2222-2222-222222222222';
  v_principal UUID; v_sarah_user UUID;
  v_y5 UUID; v_y3 UUID; v_blue UUID; v_green UUID;
  v_math UUID; v_sci UUID;
  v_amari UUID; v_green_pupil UUID; v_sitting UUID; v_msg TEXT;
BEGIN
  SELECT auth_user_id INTO v_principal FROM public.people WHERE lower(email) = 'principal@somacampus.ug';
  SELECT auth_user_id INTO v_sarah_user FROM public.people WHERE lower(email) = 'teacher@somacampus.ug';
  SELECT id INTO v_y5 FROM public.classes WHERE school_id = g AND name = 'Year 5';
  SELECT id INTO v_y3 FROM public.classes WHERE school_id = g AND name = 'Year 3';
  SELECT id INTO v_blue FROM public.streams WHERE class_id = v_y5 AND name = 'Blue';
  SELECT id INTO v_green FROM public.streams WHERE class_id = v_y5 AND name = 'Green';
  SELECT id INTO v_math FROM public.subjects WHERE school_id = g AND code = 'MATH';
  SELECT id INTO v_sci FROM public.subjects WHERE school_id = g AND code = 'SCI';
  SELECT st.id INTO v_amari FROM public.students st JOIN public.people p ON p.id = st.person_id WHERE lower(p.email) = 'student@somacampus.ug';
  SELECT en.student_id INTO v_green_pupil FROM public.student_enrolments en WHERE en.stream_id = v_green AND en.status = 'active' LIMIT 1;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sarah_user, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO proof VALUES
    ('quiz for one stream works (was a database error)', public.is_teacher_authorized_for_quiz_context(g, v_y5, v_math, v_blue, NULL, NULL)),
    ('quiz for the whole year when she teaches every stream', public.is_teacher_authorized_for_quiz_context(g, v_y5, v_math, NULL, NULL, NULL)),
    ('no quiz in a subject she does not teach there', NOT public.is_teacher_authorized_for_quiz_context(g, v_y5, v_sci, v_blue, NULL, NULL)),
    ('no homework for a class she does not teach (was allowed)', NOT public.is_authorised_assignment_creator(g, v_y3, NULL, v_math, CURRENT_DATE, NULL, NULL)),
    ('homework for her own stream', public.is_authorised_assignment_creator(g, v_y5, v_blue, v_math, CURRENT_DATE, NULL, NULL));
  RESET ROLE;

  -- The principal gives Year 5 Green Mathematics to nobody: Sarah now teaches only Blue.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_principal, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.assign_subject_teacher(v_y5, v_green, v_math, NULL);
  INSERT INTO public.exam_sittings (school_id, subject_id, class_id, term_label, title, exam_date, max_marks, status)
  VALUES (g, v_math, v_y5, 'Term 1', 'Proof test', CURRENT_DATE, 100, 'draft') RETURNING id INTO v_sitting;
  INSERT INTO proof VALUES ('the principal keeps school-wide rights', public.is_teacher_authorized_for_quiz_context(g, v_y3, v_sci, NULL, NULL, NULL));
  RESET ROLE;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sarah_user, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO proof VALUES
    ('one stream only: no whole-year quiz', NOT public.is_teacher_authorized_for_quiz_context(g, v_y5, v_math, NULL, NULL, NULL)),
    ('one stream only: her stream still works', public.is_teacher_authorized_for_quiz_context(g, v_y5, v_math, v_blue, NULL, NULL)),
    ('marks for her own pupils', public.i_may_mark(v_sitting, v_amari)),
    ('no marks for another stream''s pupils', NOT public.i_may_mark(v_sitting, v_green_pupil));
  BEGIN
    INSERT INTO public.exam_sittings (school_id, subject_id, class_id, term_label, title, exam_date, max_marks, status)
    VALUES (g, v_math, v_y3, 'Term 1', 'Not hers', CURRENT_DATE, 100, 'draft');
    v_msg := 'not refused';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN v_msg := 'refused';
  WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof VALUES ('no exam sitting for a class she does not teach', v_msg = 'refused');
  RESET ROLE;
END $$;

SELECT * FROM proof;
ROLLBACK;
