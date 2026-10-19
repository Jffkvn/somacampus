-- Every identity of a signed-in person (20261019000009). Uses the RAO School demo; rolled back.
-- One sign-in linked to two person records (and two staff records) keeps access through both.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT id AS rao FROM public.schools WHERE code = 'RAO' \gset
SELECT p.auth_user_id AS parent_sub, p.id AS parent_person FROM public.people p
  WHERE p.first_name = 'Janet' AND p.last_name = 'Kintu' AND p.auth_user_id IS NOT NULL \gset
SELECT p.auth_user_id AS brian_sub, e.id AS brian_emp FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND e.employee_number = 'RAO-ST-009' \gset
SELECT s.id AS ivan FROM public.students s WHERE s.admission_number = 'RAO-2026-0024' \gset

-- A second person record on the parent's sign-in, guardian of another child with a parent-visible note.
INSERT INTO public.people(first_name, last_name, auth_user_id) VALUES ('Janet', 'Kintu (second record)', :'parent_sub')
  RETURNING id AS parent_person_2 \gset
INSERT INTO public.student_guardians(student_id, guardian_person_id, relationship, is_primary)
  VALUES (:'ivan', :'parent_person_2', 'mother', false);
INSERT INTO public.teacher_observations(school_id, student_id, class_id, teacher_id, observation_type, observation_text, visibility, observed_at)
  SELECT :'rao', :'ivan', se.class_id, :'brian_emp', 'strength', 'Second-record check: Ivan read aloud well.', 'parent_visible', now()
  FROM public.student_enrolments se WHERE se.student_id = :'ivan' AND se.status = 'active';

-- A second staff record on Brian's sign-in, with its own clock-in.
INSERT INTO public.people(first_name, last_name, auth_user_id) VALUES ('Brian', 'Mugisha (second record)', :'brian_sub')
  RETURNING id AS brian_person_2 \gset
INSERT INTO public.employees(person_id, school_id, employee_number, role, status)
  VALUES (:'brian_person_2', :'rao', 'RAO-ST-TEST', 'Teacher', 'active') RETURNING id AS brian_emp_2 \gset
INSERT INTO public.teacher_attendance(employee_id, school_id, date, clock_in, verification_status)
  VALUES (:'brian_emp_2', :'rao', '2031-01-06', '07:40', 'verified_manual');

SELECT count(*) AS want_links FROM public.student_guardians WHERE guardian_person_id IN (:'parent_person', :'parent_person_2') \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'parent_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS got_links, count(*) FILTER (WHERE student_id = :'ivan') AS got_ivan_link FROM public.student_guardians \gset
SELECT count(*) AS got_ivan_note FROM public.teacher_observations WHERE student_id = :'ivan' \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'brian_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) FILTER (WHERE employee_id = :'brian_emp') AS got_own_1, count(*) FILTER (WHERE employee_id = :'brian_emp_2') AS got_own_2,
       count(*) FILTER (WHERE employee_id NOT IN (:'brian_emp', :'brian_emp_2')) AS got_others
  FROM public.teacher_attendance \gset
RESET ROLE;

CREATE TEMP TABLE identities_result AS SELECT
  :got_links::int got_links, :want_links::int want_links, :got_ivan_link::int got_ivan_link, :got_ivan_note::int got_ivan_note,
  :got_own_1::int got_own_1, :got_own_2::int got_own_2, :got_others::int got_others;

DO $check$
DECLARE r RECORD;
BEGIN
  SELECT * INTO r FROM identities_result;
  IF r.got_links <> r.want_links OR r.got_ivan_link <> 1 THEN
    RAISE EXCEPTION 'parent with two person records: saw % links (want %), second-record link seen %', r.got_links, r.want_links, r.got_ivan_link; END IF;
  IF r.got_ivan_note < 1 THEN RAISE EXCEPTION 'parent did not see the note about the second-record child'; END IF;
  IF r.got_own_1 = 0 OR r.got_own_2 <> 1 THEN RAISE EXCEPTION 'teacher with two staff records: own clock-ins % and %', r.got_own_1, r.got_own_2; END IF;
  IF r.got_others <> 0 THEN RAISE EXCEPTION 'teacher saw % clock-ins of other staff', r.got_others; END IF;
  RAISE NOTICE 'all_my_identities: OK';
END
$check$;
ROLLBACK;
