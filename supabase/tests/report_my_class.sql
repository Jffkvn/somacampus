-- Reports batch 5b (20261023100006); rolled back. A teacher sees only their own class; leaders see any class.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; r JSONB; v_msg TEXT; who TEXT;
  v_teacher_auth UUID; v_emp UUID; v_class UUID; v_stream UUID; v_other_class UUID; v_other_stream UUID; v_pupils INT;
BEGIN
  -- A current class teacher with a sign-in.
  SELECT pe.auth_user_id, ct.teacher_id, ct.class_id, ct.stream_id INTO v_teacher_auth, v_emp, v_class, v_stream
  FROM public.class_teachers ct JOIN public.employees e ON e.id = ct.teacher_id JOIN public.people pe ON pe.id = e.person_id
  WHERE ct.school_id = g AND pe.auth_user_id IS NOT NULL AND ct.effective_from <= current_date AND (ct.effective_to IS NULL OR ct.effective_to > current_date)
  ORDER BY ct.effective_from LIMIT 1;
  -- Another class this teacher is not class teacher of.
  SELECT c.id, st.id INTO v_other_class, v_other_stream FROM public.classes c LEFT JOIN public.streams st ON st.class_id = c.id
  WHERE c.school_id = g AND c.archived_at IS NULL AND (c.id <> v_class OR st.id IS DISTINCT FROM v_stream) LIMIT 1;
  SELECT count(DISTINCT en.student_id) INTO v_pupils FROM public.student_enrolments en
  WHERE en.school_id = g AND en.status = 'active' AND en.class_id = v_class AND (v_stream IS NULL OR en.stream_id = v_stream);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_auth, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.report_my_class(g);
  BEGIN PERFORM public.report_my_class(g, v_other_class, v_other_stream); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES
    ('a class teacher gets their own class', v_teacher_auth IS NOT NULL AND (r->>'classId')::uuid = v_class AND (r->>'streamId')::uuid IS NOT DISTINCT FROM v_stream),
    ('every pupil in the class has a row', jsonb_array_length(r->'pupils') = v_pupils),
    ('the four counts add up to the pupils', ((r->'counts'->>'onTrack')::int + (r->'counts'->>'watch')::int + (r->'counts'->>'needsHelp')::int + (r->'counts'->>'noData')::int) = v_pupils),
    ('a class teacher cannot choose other classes', NOT (r->>'canChoose')::boolean AND jsonb_array_length(r->'options') = 0),
    ('a class teacher is refused another class', v_msg LIKE 'This report is for the class teacher of the class%');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'principal@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.report_my_class(g, v_other_class, v_other_stream);
  BEGIN PERFORM public.report_my_class(g, gen_random_uuid()); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES
    ('the principal can open any class', (r->>'classId')::uuid = v_other_class AND (r->>'canChoose')::boolean),
    ('an unknown class is refused', v_msg = 'That class is not part of this school.');

  FOREACH who IN ARRAY ARRAY['parent@somacampus.ug', 'student@somacampus.ug', 'bursar@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.report_my_class(g, v_class, v_stream); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' is refused the class report', v_msg LIKE 'This report is for the class teacher of the class%');
  END LOOP;
END $$;
SELECT * FROM proof;
ROLLBACK;
