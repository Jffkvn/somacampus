-- Reports batch 4 (20261023100004); rolled back. Who may read the staff report, and that its figures add up.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; r JSONB; v_msg TEXT; who TEXT;
  v_pay NUMERIC; v_teachers INT; v_days INT;
BEGIN
  FOREACH who IN ARRAY ARRAY['principal@somacampus.ug', 'admin@somacampus.ug', 'bursar@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    r := public.report_staff(g);
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' gets the staff report', r ? 'from' AND jsonb_typeof(r->'teachers') = 'array');
  END LOOP;

  SELECT COALESCE(sum(pi.gross_salary + pi.nssf_employer), 0) INTO v_pay
  FROM public.school_payroll_items pi JOIN public.school_payroll_runs ru ON ru.id = pi.payroll_run_id JOIN public.payroll_periods pp ON pp.id = ru.period_id
  WHERE ru.school_id = g AND ru.status IN ('approved', 'finalized') AND pp.period_start <= (r->>'to')::date AND pp.period_end >= (r->>'from')::date;
  SELECT count(*) INTO v_teachers FROM public.employees WHERE school_id = g AND status = 'active' AND is_teacher;
  SELECT count(*) INTO v_days FROM generate_series((r->>'from')::date, (r->>'to')::date, interval '1 day') d
  WHERE extract(isodow FROM d) BETWEEN 1 AND 5
    AND NOT EXISTS (SELECT 1 FROM public.public_holidays h WHERE h.school_id = g AND h.is_active AND h.holiday_date = d::date);
  INSERT INTO proof VALUES
    ('payroll this month matches the payroll items', (r->>'payrollMonth')::numeric = v_pay),
    ('departments add up to payroll this month', (SELECT COALESCE(sum((x->>'cost')::numeric), 0) FROM jsonb_array_elements(r->'payrollByDepartment') x) = v_pay),
    ('every active teacher has a row', jsonb_array_length(r->'teachers') = v_teachers),
    ('school days skip weekends and holidays', (r->>'schoolDays')::int = v_days),
    ('no teacher is present more days than school days', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r->'teachers') t WHERE (t->>'present')::int > v_days)),
    ('lesson rates are percentages', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r->'teachers') t WHERE (t->>'lessonRate')::numeric NOT BETWEEN 0 AND 100));

  FOREACH who IN ARRAY ARRAY['teacher@somacampus.ug', 'parent@somacampus.ug', 'student@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.report_staff(g); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' is refused the staff report', v_msg LIKE 'Only the principal, the school office or the bursar%');
  END LOOP;

  -- The school-days helper is not callable by signed-out visitors.
  INSERT INTO proof VALUES ('school days helper is closed to anon', NOT has_function_privilege('anon', 'private.school_days(uuid,date,date)', 'execute'));
END $$;
SELECT * FROM proof;
ROLLBACK;
