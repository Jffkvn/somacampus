-- Reports batch 5a (20261023100005); rolled back. Who may read the supplies report, and that its figures match.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; r JSONB; v_msg TEXT; who TEXT; v_low INT; v_waiting INT;
BEGIN
  FOREACH who IN ARRAY ARRAY['principal@somacampus.ug', 'admin@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    r := public.report_supplies(g);
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' gets the supplies report', r ? 'lowStock' AND jsonb_typeof(r->'requests') = 'array');
  END LOOP;

  SELECT count(*) INTO v_low FROM public.consumables WHERE school_id = g AND current_quantity <= reorder_level;
  SELECT count(*) INTO v_waiting FROM public.stock_requests WHERE school_id = g AND status = 'pending';
  INSERT INTO proof VALUES
    ('running low lists every item at or below its reorder level', jsonb_array_length(r->'lowStock') = v_low),
    ('requests waiting matches pending requests', (r->>'requestsWaiting')::int = v_waiting),
    ('given out is not negative', (r->>'givenOut')::numeric >= 0);

  FOREACH who IN ARRAY ARRAY['teacher@somacampus.ug', 'parent@somacampus.ug', 'student@somacampus.ug', 'bursar@somacampus.ug'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.report_supplies(g); v_msg := 'not refused'; EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
    RESET ROLE;
    INSERT INTO proof VALUES (who || ' is refused the supplies report', v_msg LIKE 'Only the principal or the school office%');
  END LOOP;
END $$;
SELECT * FROM proof;
ROLLBACK;
