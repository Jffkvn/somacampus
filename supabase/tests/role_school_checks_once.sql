-- Proof for 20261021000006_role_school_checks_once.sql; rolled back.
-- For six test accounts, a fingerprint of every row each can see in the 52 affected tables,
-- taken before and after the migration; any difference stops it. Plain SQL (runs through the Supabase CLI).
-- The migration text goes between the two snapshots (marker below).
BEGIN;
SET LOCAL statement_timeout = '120s';
CREATE TEMP TABLE proof_actors AS
SELECT u.id AS sub, r.role_id AS role FROM auth.users u JOIN public.user_roles r ON r.user_id = u.id
WHERE (u.email, r.role_id) IN (('principal@somacampus.ug','principal'),('admin@somacampus.ug','admin'),('teacher@somacampus.ug','teacher'),
  ('parent@somacampus.ug','parent'),('student@somacampus.ug','student'),('bursar@somacampus.ug','bursar'));
CREATE TEMP TABLE proof_fp (phase TEXT, role TEXT, tbl TEXT, n BIGINT, fp TEXT);
GRANT SELECT, INSERT ON proof_fp TO authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM pg_temp.proof_actors) <> 6 THEN RAISE EXCEPTION 'All six test accounts are needed'; END IF; END $$;
DO $do$
DECLARE a RECORD; t TEXT; fp TEXT; n BIGINT;
BEGIN
  FOR a IN SELECT * FROM pg_temp.proof_actors ORDER BY role LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', a.sub, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    FOREACH t IN ARRAY ARRAY['activity_clearances','activity_enrolments','advance_repayments','ai_gateway_audit','calendar_events','community_members','community_posts','community_replies','community_reports','employee_payroll_profiles','employees','exam_marks','exam_paper_templates','exam_paper_versions','exam_papers','exam_sittings','family_sign_in_events','fee_adjustments','fee_categories','fee_payments','fee_structures','financial_audit_logs','grading_scales','issued_reports','learning_quiz_items','learning_quiz_questions','learning_quizzes','learning_results','leave_entitlements','leave_requests','lessons','payment_allocations','payroll_periods','payroll_tax_configurations','peer_review_responses','peer_review_tasks','promotion_records','school_activities','school_calendars','school_expense_categories','school_expenses','school_payroll_items','school_payroll_runs','school_timetable_policies','staff_advances','staff_sign_in_events','student_charges','student_fee_accounts','teacher_attendance','teacher_observations','teacher_official_subjects','timetable_subject_preferences'] LOOP
      BEGIN
        EXECUTE format('SELECT count(*), md5(coalesce(string_agg(x::text, %L ORDER BY x::text), %L)) FROM public.%I x', '|', '', t) INTO n, fp;
      EXCEPTION WHEN insufficient_privilege THEN n := -1; fp := 'denied';
      END;
      INSERT INTO pg_temp.proof_fp VALUES ('before', a.role, t, n, fp);
    END LOOP;
    RESET ROLE;
  END LOOP;
END $do$;

-- >>> MIGRATION 20261021000006 GOES HERE <<<
DO $do$
DECLARE a RECORD; t TEXT; fp TEXT; n BIGINT;
BEGIN
  FOR a IN SELECT * FROM pg_temp.proof_actors ORDER BY role LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', a.sub, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    FOREACH t IN ARRAY ARRAY['activity_clearances','activity_enrolments','advance_repayments','ai_gateway_audit','calendar_events','community_members','community_posts','community_replies','community_reports','employee_payroll_profiles','employees','exam_marks','exam_paper_templates','exam_paper_versions','exam_papers','exam_sittings','family_sign_in_events','fee_adjustments','fee_categories','fee_payments','fee_structures','financial_audit_logs','grading_scales','issued_reports','learning_quiz_items','learning_quiz_questions','learning_quizzes','learning_results','leave_entitlements','leave_requests','lessons','payment_allocations','payroll_periods','payroll_tax_configurations','peer_review_responses','peer_review_tasks','promotion_records','school_activities','school_calendars','school_expense_categories','school_expenses','school_payroll_items','school_payroll_runs','school_timetable_policies','staff_advances','staff_sign_in_events','student_charges','student_fee_accounts','teacher_attendance','teacher_observations','teacher_official_subjects','timetable_subject_preferences'] LOOP
      BEGIN
        EXECUTE format('SELECT count(*), md5(coalesce(string_agg(x::text, %L ORDER BY x::text), %L)) FROM public.%I x', '|', '', t) INTO n, fp;
      EXCEPTION WHEN insufficient_privilege THEN n := -1; fp := 'denied';
      END;
      INSERT INTO pg_temp.proof_fp VALUES ('after', a.role, t, n, fp);
    END LOOP;
    RESET ROLE;
  END LOOP;
END $do$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_temp.proof_fp b JOIN pg_temp.proof_fp a ON a.phase='after' AND a.role=b.role AND a.tbl=b.tbl
             WHERE b.phase='before' AND (a.n, a.fp) IS DISTINCT FROM (b.n, b.fp)) THEN
    RAISE EXCEPTION 'ACCESS CHANGED: a role sees different rows after the migration';
  END IF;
  IF (SELECT count(*) FROM pg_temp.proof_fp) <> 2 * 6 * 52 THEN RAISE EXCEPTION 'Incomplete coverage'; END IF;
END $$;
SELECT 'identical for all six roles' AS result, count(DISTINCT tbl) AS tables, sum(n) FILTER (WHERE phase='after') AS rows_checked FROM pg_temp.proof_fp;
ROLLBACK;
