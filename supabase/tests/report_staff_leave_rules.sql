-- 20261024000002 (Codex review, finding 4); rolled back. The Staff report's annual leave left follows the
-- HR leave balance rules: default entitlement, approved and pending days, cross-year requests split.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; v_type UUID; v_emp UUID; r JSONB; lb RECORD;
BEGIN
  SELECT e.id INTO v_emp FROM public.employees e WHERE e.school_id = g AND e.status = 'active' AND e.is_teacher ORDER BY e.id LIMIT 1;
  UPDATE public.leave_types SET archived_at = now() WHERE school_id = g AND code = 'annual' AND archived_at IS NULL;
  INSERT INTO public.leave_types (school_id, code, name, is_paid, default_entitlement_days)
  VALUES (g, 'annual', 'Annual leave (proof)', true, 21) RETURNING id INTO v_type;

  -- Wholly in 2026: its recorded 5 working days count.
  INSERT INTO public.leave_requests (school_id, employee_id, leave_type_id, start_date, end_date, working_days, day_portion, reason, status)
  VALUES (g, v_emp, v_type, '2026-03-02', '2026-03-06', 5, 'full', 'Proof: family visit', 'approved');
  -- Crosses into 2027 (5 working days): only Wed 30 and Thu 31 December count for 2026.
  INSERT INTO public.leave_requests (school_id, employee_id, leave_type_id, start_date, end_date, working_days, day_portion, reason, status)
  VALUES (g, v_emp, v_type, '2026-12-30', '2027-01-05', 5, 'full', 'Proof: new year travel', 'approved');
  -- Pending: deducted too, as on the HR page.
  INSERT INTO public.leave_requests (school_id, employee_id, leave_type_id, start_date, end_date, working_days, day_portion, reason, status)
  VALUES (g, v_emp, v_type, '2026-11-10', '2026-11-10', 1, 'full', 'Proof: appointment', 'pending');

  SELECT * INTO lb FROM private.leave_balances(g, v_emp, 2026) WHERE code = 'annual';
  INSERT INTO proof VALUES
    ('default entitlement used when the staff member has none of their own', lb.entitled = 21),
    ('approved days: 5 inside the year + 2 of the cross-year request', lb.used = 7),
    ('pending days deducted', lb.pending = 1),
    ('available = 21 - 7 - 1', lb.available = 13),
    ('only this year: the 2027 part counts in 2027', (SELECT used FROM private.leave_balances(g, v_emp, 2027) WHERE code = 'annual') = 3);

  -- The report shows it for the teacher (the report's year is today's, 2026).
  PERFORM set_config('request.jwt.claims', json_build_object('sub', (SELECT auth_user_id FROM public.people WHERE lower(email) = 'principal@somacampus.ug'), 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.report_staff(g);
  RESET ROLE;
  INSERT INTO proof VALUES ('the Staff report shows the same annual leave left',
    (SELECT (t->>'leaveLeft')::numeric FROM jsonb_array_elements(r->'teachers') t WHERE (t->>'employeeId')::uuid = v_emp) = 13);
END $$;
SELECT * FROM proof;
ROLLBACK;
