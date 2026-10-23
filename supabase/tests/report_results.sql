-- Reports batch 3 (20261023100003); rolled back. Who may read the results report, and that its average is right.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; r JSONB; rc JSONB; v_msg TEXT; who TEXT;
  v_class UUID; v_avg NUMERIC; v_class_name TEXT;
BEGIN
  FOREACH who IN ARRAY ARRAY['principal@somacampus.ug', 'admin@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    r := public.report_results(g);
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' gets the results report', r ? 'from' AND jsonb_typeof(r->'bySubject') = 'array' AND jsonb_typeof(r->'classes') = 'array');
  END LOOP;

  -- The whole-school average, worked out separately: mean over pupils and subjects of each pupil's mean percentage.
  SELECT round(avg(x.pct), 1) INTO v_avg FROM (
    SELECT lr.student_id, COALESCE(q.subject_id, a.subject_id, es.subject_id) AS subject_id, avg(100.0 * lr.score / lr.max_score) AS pct
    FROM public.learning_results lr
    LEFT JOIN public.learning_quizzes q ON q.id = lr.quiz_id
    LEFT JOIN public.assignments a ON a.id = lr.assignment_id
    LEFT JOIN public.exam_marks em ON em.learning_result_id = lr.id
    LEFT JOIN public.exam_sittings es ON es.id = em.sitting_id
    WHERE lr.school_id = g AND lr.superseded_by IS NULL AND lr.score IS NOT NULL AND lr.max_score > 0
      AND (COALESCE(lr.marked_at, lr.created_at) AT TIME ZONE 'Africa/Kampala')::date BETWEEN (r->>'from')::date AND (r->>'to')::date
      AND COALESCE(q.subject_id, a.subject_id, es.subject_id) IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.student_enrolments en JOIN public.classes c ON c.id = en.class_id AND c.archived_at IS NULL
                  WHERE en.student_id = lr.student_id AND en.school_id = g AND en.status = 'active')
    GROUP BY 1, 2) x;
  INSERT INTO proof VALUES
    ('school average matches a separate count', (r->>'average')::numeric IS NOT DISTINCT FROM v_avg),
    ('subject averages are percentages', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r->'bySubject') s WHERE (s->>'average')::numeric NOT BETWEEN 0 AND 100)),
    ('improved and went down are within pupils compared', (r->>'pupilsImproved')::int + (r->>'pupilsWentDown')::int <= (r->>'pupilsCompared')::int);

  -- One class: only that class's streams come back.
  SELECT c.id, c.name INTO v_class, v_class_name FROM public.classes c WHERE c.school_id = g AND c.archived_at IS NULL AND c.name = 'Year 5';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'principal@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  rc := public.report_results(g, v_class);
  BEGIN PERFORM public.report_results(g, gen_random_uuid()); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES
    ('one class shows only its streams', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(rc->'byGroup') x WHERE (x->>'classId')::uuid <> v_class)),
    ('an unknown class is refused', v_msg = 'That class is not part of this school.');

  FOREACH who IN ARRAY ARRAY['teacher@somacampus.ug', 'parent@somacampus.ug', 'student@somacampus.ug', 'bursar@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.report_results(g); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' is refused the results report', v_msg LIKE 'Only the principal or the school office%');
  END LOOP;
END $$;
SELECT * FROM proof;
ROLLBACK;
