-- Reports batch 2 (20261023100002); rolled back. Who may read the money report, and that its figures add up.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; m JSONB; v_msg TEXT; who TEXT; v_term UUID;
  v_expected NUMERIC; v_paid NUMERIC;
BEGIN
  FOREACH who IN ARRAY ARRAY['principal@somacampus.ug', 'admin@somacampus.ug', 'bursar@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    m := public.report_money(g);
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' gets the money report', m->'term' IS NOT NULL AND jsonb_typeof(m->'byClass') = 'array');
  END LOOP;

  v_term := (m->'term'->>'id')::uuid;
  SELECT sum(assessed_amount), sum(paid_amount) INTO v_expected, v_paid FROM public.student_fee_accounts WHERE school_id = g AND term_id = v_term;
  INSERT INTO proof VALUES
    ('expected matches the fee accounts', (m->>'expected')::numeric = COALESCE(v_expected, 0)),
    ('received matches the fee accounts', (m->>'received')::numeric = COALESCE(v_paid, 0)),
    ('classes add up to the whole school',
      (SELECT sum((x->>'expected')::numeric) FROM jsonb_array_elements(m->'byClass') x) IS NOT DISTINCT FROM NULLIF((m->>'expected')::numeric, 0)
      AND (SELECT COALESCE(sum((x->>'pupils')::int), 0) FROM jsonb_array_elements(m->'byClass') x) = (m->>'pupils')::int),
    ('who owes adds up to still owed', (SELECT COALESCE(sum((x->>'owed')::numeric), 0) FROM jsonb_array_elements(m->'owing') x) = (m->>'owed')::numeric),
    ('collected is a percentage', (m->>'rate') IS NULL OR (m->>'rate')::numeric BETWEEN 0 AND 100);

  FOREACH who IN ARRAY ARRAY['teacher@somacampus.ug', 'parent@somacampus.ug', 'student@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.report_money(g); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' is refused the money report', v_msg LIKE 'Only the principal, the school office or the bursar%');
  END LOOP;

  -- A term from outside the school is refused, not answered.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'principal@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.report_money(g, gen_random_uuid()); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES ('an unknown term is refused', v_msg = 'That term is not part of this school.');
END $$;
SELECT * FROM proof;
ROLLBACK;
