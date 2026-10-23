-- Reports batch 1 (20261023100001); rolled back. Who may read the school reports, and that they return.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; j JSONB; a JSONB; v_msg TEXT; who TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'principal@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  j := public.report_today(g);
  a := public.report_attendance(g);
  RESET ROLE;
  INSERT INTO proof VALUES
    ('principal gets the daily view', j ? 'today' AND j ? 'registersNotTaken' AND jsonb_typeof(j->'week') = 'array'),
    ('principal sees fee figures', j->'feesThisWeek' IS NOT NULL AND jsonb_typeof(j->'feesThisWeek') = 'number'),
    ('attendance report has every class', jsonb_array_length(a->'byClass') >= 10),
    ('attendance rate is a percentage', (a->>'rate') IS NULL OR (a->>'rate')::numeric BETWEEN 0 AND 100);
  FOREACH who IN ARRAY ARRAY['teacher@somacampus.ug', 'parent@somacampus.ug', 'student@somacampus.ug', 'bursar@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.report_today(g); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' is refused school reports', v_msg LIKE 'Only the principal or the school office%');
  END LOOP;
END $$;
SELECT * FROM proof;
ROLLBACK;
