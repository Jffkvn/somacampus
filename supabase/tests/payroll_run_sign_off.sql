-- Payroll sign-off (20261019000008). Uses the RAO School demo data (built by scripts/seed-rao-demo.py on the demo branch, demo/rao-school); rolled back.
-- The admin prepares a run, the director approves it, the admin locks it as paid: each step is
-- recorded against the signed-in person, even if the request names someone else.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT id AS rao FROM public.schools WHERE code = 'RAO' \gset
SELECT p.id AS prossy, p.auth_user_id AS prossy_sub FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND e.employee_number = 'RAO-ST-003' \gset
SELECT p.id AS ruth, p.auth_user_id AS ruth_sub FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND e.employee_number = 'RAO-ST-001' \gset
INSERT INTO public.payroll_periods(school_id, period_start, period_end, period_month, label)
  VALUES (:'rao', '2031-01-01', '2031-01-31', '2031-01', 'Sign-off test') RETURNING id AS period \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'prossy_sub', 'role', 'authenticated')::text, true) \gset
INSERT INTO public.school_payroll_runs(school_id, period_id, status, created_by)
  VALUES (:'rao', :'period', 'calculated', :'ruth') RETURNING id AS run \gset
UPDATE public.school_payroll_runs SET status = 'under_review' WHERE id = :'run';
SELECT set_config('request.jwt.claims', json_build_object('sub', :'ruth_sub', 'role', 'authenticated')::text, true) \gset
UPDATE public.school_payroll_runs SET status = 'approved', approved_by = :'prossy' WHERE id = :'run';
SELECT set_config('request.jwt.claims', json_build_object('sub', :'prossy_sub', 'role', 'authenticated')::text, true) \gset
UPDATE public.school_payroll_runs SET status = 'finalized' WHERE id = :'run';
RESET ROLE;

CREATE TEMP TABLE sign_off_result AS
  SELECT created_by = :'prossy' AS prepared_ok, approved_by = :'ruth' AS approved_ok, approved_at IS NOT NULL AS approved_time,
         finalized_by = :'prossy' AS locked_ok, finalized_at IS NOT NULL AS locked_time
  FROM public.school_payroll_runs WHERE id = :'run';

DO $check$
DECLARE r RECORD;
BEGIN
  SELECT * INTO r FROM sign_off_result;
  IF NOT r.prepared_ok THEN RAISE EXCEPTION 'prepared-by was not the signed-in admin'; END IF;
  IF NOT (r.approved_ok AND r.approved_time) THEN RAISE EXCEPTION 'approved-by was not the signed-in director'; END IF;
  IF NOT (r.locked_ok AND r.locked_time) THEN RAISE EXCEPTION 'locked-by was not the signed-in admin'; END IF;
  RAISE NOTICE 'payroll_run_sign_off: OK';
END
$check$;
ROLLBACK;
