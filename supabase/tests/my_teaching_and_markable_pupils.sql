-- Teacher reads (20261021000004); rolled back. David teaches Science in Years 4–6; Sarah teaches no Science.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; v_s UUID; v_n INT; v_all INT;
BEGIN
  INSERT INTO public.exam_sittings (school_id, subject_id, class_id, term_label, title, exam_date, max_marks, status)
  SELECT g, s.id, c.id, 'Term 1', 'Proof', CURRENT_DATE, 100, 'draft' FROM public.subjects s, public.classes c
  WHERE s.school_id = g AND s.code = 'SCI' AND c.school_id = g AND c.name = 'Year 5' RETURNING id INTO v_s;
  SELECT count(*) INTO v_all FROM public.student_enrolments en JOIN public.classes c ON c.id = en.class_id WHERE c.school_id = g AND c.name = 'Year 5' AND en.status = 'active';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'david.m@graceschool.ac.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.my_markable_pupils(v_s);
  INSERT INTO proof VALUES ('David marks all of Year 5 Science', v_n = v_all AND v_n > 0);
  INSERT INTO proof SELECT 'David teaches Science in Years 4 to 6', count(*) = 4 FROM public.my_teaching(g);
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'teacher@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.my_markable_pupils(v_s);
  INSERT INTO proof VALUES ('Sarah marks no Science', v_n = 0);
  RESET ROLE;
END $$;
SELECT * FROM proof;
ROLLBACK;
