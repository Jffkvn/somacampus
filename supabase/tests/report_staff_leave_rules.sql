-- 20261024000002 (Codex review, finding 4); rolled back. The Staff report's annual leave left follows the
-- HR leave balance rules: default entitlement, approved and pending days, cross-year requests split.
-- Works whether or not the school already has an annual leave type (leave type codes are unique per
-- school, archived ones included), and whatever leave the teacher already has: it measures the change
-- made by three requests added here.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE
  g CONSTANT UUID := '22222222-2222-2222-2222-222222222222';
  v_type UUID; v_emp UUID; v_own NUMERIC; r JSONB; b0 RECORD; b1 RECORD; n0 NUMERIC; n1 NUMERIC;
BEGIN
  SELECT e.id INTO v_emp FROM public.employees e WHERE e.school_id = g AND e.status = 'active' AND e.is_teacher ORDER BY e.id LIMIT 1;

  -- The school's annual leave type, or a new one when it has none.
  SELECT id INTO v_type FROM public.leave_types WHERE school_id = g AND code = 'annual';
  IF v_type IS NULL THEN
    INSERT INTO public.leave_types (school_id, code, name, is_paid, default_entitlement_days)
    VALUES (g, 'annual', 'Annual leave (proof)', true, 100) RETURNING id INTO v_type;
  ELSE
    UPDATE public.leave_types SET archived_at = NULL, default_entitlement_days = 100 WHERE id = v_type;
  END IF;
  -- Allowances large enough that existing leave never reaches the floor of 0. A teacher with an
  -- allowance of their own gets 90, so the check below covers whichever rule applies.
  UPDATE public.leave_entitlements SET entitled_days = 90 WHERE employee_id = v_emp AND leave_type_id = v_type AND leave_year = 2026;
  SELECT entitled_days INTO v_own FROM public.leave_entitlements WHERE employee_id = v_emp AND leave_type_id = v_type AND leave_year = 2026;

  SELECT * INTO b0 FROM private.leave_balances(g, v_emp, 2026) WHERE code = 'annual';
  SELECT used INTO n0 FROM private.leave_balances(g, v_emp, 2027) WHERE code = 'annual';

  -- Wholly in 2026: its recorded 5 working days count.
  INSERT INTO public.leave_requests (school_id, employee_id, leave_type_id, start_date, end_date, working_days, day_portion, reason, status)
  VALUES (g, v_emp, v_type, '2026-03-02', '2026-03-06', 5, 'full', 'Proof: family visit', 'approved');
  -- Crosses into 2027 (5 working days): only Wed 30 and Thu 31 December count for 2026.
  INSERT INTO public.leave_requests (school_id, employee_id, leave_type_id, start_date, end_date, working_days, day_portion, reason, status)
  VALUES (g, v_emp, v_type, '2026-12-30', '2027-01-05', 5, 'full', 'Proof: new year travel', 'approved');
  -- Pending: deducted too, as on the HR page.
  INSERT INTO public.leave_requests (school_id, employee_id, leave_type_id, start_date, end_date, working_days, day_portion, reason, status)
  VALUES (g, v_emp, v_type, '2026-11-10', '2026-11-10', 1, 'full', 'Proof: appointment', 'pending');

  SELECT * INTO b1 FROM private.leave_balances(g, v_emp, 2026) WHERE code = 'annual';
  SELECT used INTO n1 FROM private.leave_balances(g, v_emp, 2027) WHERE code = 'annual';
  INSERT INTO proof VALUES
    ('the teacher''s own allowance, else the leave type''s default', b1.entitled = COALESCE(v_own, 100)),
    ('approved days added: 5 inside the year + 2 of the cross-year request', b1.used - b0.used = 7),
    ('pending days added: 1', b1.pending - b0.pending = 1),
    ('available falls by 8', b0.available - b1.available = 8),
    ('only this year: the 2027 part counts in 2027', n1 - n0 = 3);

  -- The report shows the same figure for the teacher (the report's year is today's, 2026).
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'principal@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.report_staff(g);
  RESET ROLE;
  INSERT INTO proof VALUES ('the Staff report shows the same annual leave left',
    (SELECT (t->>'leaveLeft')::numeric FROM jsonb_array_elements(r->'teachers') t WHERE (t->>'employeeId')::uuid = v_emp) = b1.available);
END $$;
SELECT * FROM proof;
ROLLBACK;
