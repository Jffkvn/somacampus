-- Staff clock-in privacy (20261019000006) and teacher names on parents' notes (20261019000007).
-- Uses the RAO School demo data (built by scripts/seed-rao-demo.py on the demo branch, demo/rao-school) and any other school's principal; rolled back.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT id AS rao FROM public.schools WHERE code = 'RAO' \gset
SELECT p.auth_user_id AS parent_sub FROM public.people p
  WHERE p.first_name = 'Janet' AND p.last_name = 'Kintu' AND p.auth_user_id IS NOT NULL \gset
SELECT p.auth_user_id AS brian_sub, e.id AS brian_emp FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND p.first_name = 'Brian' AND p.last_name = 'Mugisha' \gset
SELECT p.auth_user_id AS head_sub FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND p.first_name = 'Joseph' AND p.last_name = 'Ssemakula' \gset
SELECT ur.user_id AS other_head_sub FROM public.user_roles ur
  WHERE ur.role_id IN ('principal', 'admin') AND ur.school_id <> :'rao'
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r2 WHERE r2.user_id = ur.user_id AND r2.school_id = :'rao')
  LIMIT 1 \gset
SELECT s.id AS ethan FROM public.students s WHERE s.admission_number = 'RAO-2026-0031' \gset
SELECT s.id AS ivan FROM public.students s WHERE s.admission_number = 'RAO-2026-0024' \gset

SELECT count(*) AS want_brian FROM public.teacher_attendance WHERE employee_id = :'brian_emp' \gset
SELECT count(*) AS want_head FROM public.teacher_attendance WHERE school_id = :'rao' \gset
SELECT count(*) AS want_notes FROM public.teacher_observations
  WHERE student_id = :'ethan' AND visibility = 'parent_visible' \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'parent_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS parent_clock FROM public.teacher_attendance \gset
SELECT count(*) AS parent_notes, count(teacher_name) AS parent_named,
       bool_and(teacher_name IN ('Brian Mugisha', 'Florence Atim')) AS parent_names_ok
  FROM public.get_child_teacher_notes(:'rao', :'ethan') \gset
SELECT count(*) AS parent_other_child FROM public.get_child_teacher_notes(:'rao', :'ivan') \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'brian_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS brian_clock, count(*) FILTER (WHERE employee_id <> :'brian_emp') AS brian_others FROM public.teacher_attendance \gset
SELECT count(*) AS brian_notes_rpc FROM public.get_child_teacher_notes(:'rao', :'ethan') \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'head_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) FILTER (WHERE school_id = :'rao') AS head_clock, count(*) FILTER (WHERE school_id <> :'rao') AS head_other
  FROM public.teacher_attendance \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'other_head_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS other_head_rao FROM public.teacher_attendance WHERE school_id = :'rao' \gset
RESET ROLE;

-- psql does not fill in variables inside $$ blocks, so the results go through a table.
CREATE TEMP TABLE privacy_result AS SELECT
  :parent_clock::int parent_clock, :parent_notes::int parent_notes, :parent_named::int parent_named,
  :'parent_names_ok'::boolean parent_names_ok, :parent_other_child::int parent_other_child, :want_notes::int want_notes,
  :brian_clock::int brian_clock, :brian_others::int brian_others, :want_brian::int want_brian,
  :brian_notes_rpc::int brian_notes_rpc, :head_clock::int head_clock, :head_other::int head_other,
  :want_head::int want_head, :other_head_rao::int other_head_rao;

DO $check$
DECLARE r RECORD;
BEGIN
  SELECT * INTO r FROM privacy_result;
  IF r.parent_clock <> 0 THEN RAISE EXCEPTION 'parent saw % staff clock-ins', r.parent_clock; END IF;
  IF r.brian_others <> 0 OR r.brian_clock <> r.want_brian OR r.want_brian = 0 THEN
    RAISE EXCEPTION 'teacher clock-ins: saw % (% of others), want % of their own', r.brian_clock, r.brian_others, r.want_brian; END IF;
  IF r.head_clock <> r.want_head OR r.head_other <> 0 THEN
    RAISE EXCEPTION 'principal clock-ins: % of own school (want %), % of others', r.head_clock, r.want_head, r.head_other; END IF;
  IF r.other_head_rao <> 0 THEN RAISE EXCEPTION 'another school''s leader saw % RAO clock-ins', r.other_head_rao; END IF;
  IF r.parent_notes <> r.want_notes OR r.want_notes = 0 THEN RAISE EXCEPTION 'parent notes: got %, want %', r.parent_notes, r.want_notes; END IF;
  IF r.parent_named <> r.parent_notes OR NOT r.parent_names_ok THEN RAISE EXCEPTION 'parent notes are missing the teacher''s name'; END IF;
  IF r.parent_other_child <> 0 THEN RAISE EXCEPTION 'parent saw % notes about another family''s child', r.parent_other_child; END IF;
  IF r.brian_notes_rpc <> 0 THEN RAISE EXCEPTION 'non-parent got % notes from the parent lookup', r.brian_notes_rpc; END IF;
  RAISE NOTICE 'staff_clock_in_privacy_and_note_names: OK';
END
$check$;
ROLLBACK;
