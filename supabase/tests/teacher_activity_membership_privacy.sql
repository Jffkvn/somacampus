-- Run with an authorised PostgreSQL connection after migration 20261013000001.
-- Isolated synthetic fixtures; every mutation is rolled back, including on
-- failure (psql -v ON_ERROR_STOP=1). No existing school/person records are used.
BEGIN;
SET LOCAL statement_timeout = '10s';

CREATE TEMP TABLE activity_privacy_ids (name TEXT PRIMARY KEY, id UUID NOT NULL) ON COMMIT DROP;
INSERT INTO activity_privacy_ids(name, id)
SELECT name, gen_random_uuid() FROM unnest(ARRAY[
  'school', 'foreign_school', 'year', 'foreign_year', 'term', 'foreign_term',
  'class', 'other_class', 'foreign_class', 'blue', 'red', 'club', 'foreign_club',
  'teacher_user', 'expired_user', 'future_user', 'unassigned_user', 'parent_user', 'bursar_user',
  'teacher_person', 'expired_person', 'future_person', 'unassigned_person', 'parent_person',
  'teacher_employee', 'expired_employee', 'future_employee', 'unassigned_employee',
  'own_person', 'other_person', 'other_class_person', 'foreign_person',
  'own_pupil', 'other_pupil', 'other_class_pupil', 'foreign_pupil'
]) AS keys(name);
GRANT SELECT ON activity_privacy_ids TO authenticated;

CREATE FUNCTION pg_temp.test_id(p_name TEXT) RETURNS UUID LANGUAGE sql AS $$
  SELECT id FROM activity_privacy_ids WHERE name = p_name;
$$;
CREATE FUNCTION pg_temp.require(p_ok BOOLEAN, p_message TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %', p_message; END IF;
END;
$$;

INSERT INTO public.schools(id, name, code)
VALUES (pg_temp.test_id('school'), 'Activity privacy isolated school', pg_temp.test_id('school')::text),
       (pg_temp.test_id('foreign_school'), 'Activity privacy other school', pg_temp.test_id('foreign_school')::text);
INSERT INTO public.academic_years(id, school_id, name, start_date, end_date)
VALUES (pg_temp.test_id('year'), pg_temp.test_id('school'), 'Privacy test', CURRENT_DATE - 100, CURRENT_DATE + 100),
       (pg_temp.test_id('foreign_year'), pg_temp.test_id('foreign_school'), 'Privacy test', CURRENT_DATE - 100, CURRENT_DATE + 100);
INSERT INTO public.terms(id, academic_year_id, name, term_number, start_date, end_date)
VALUES (pg_temp.test_id('term'), pg_temp.test_id('year'), 'Privacy test', 1, CURRENT_DATE - 100, CURRENT_DATE + 100),
       (pg_temp.test_id('foreign_term'), pg_temp.test_id('foreign_year'), 'Privacy test', 1, CURRENT_DATE - 100, CURRENT_DATE + 100);
INSERT INTO public.classes(id, school_id, name, stage_level)
VALUES (pg_temp.test_id('class'), pg_temp.test_id('school'), 'Year 3', '3'),
       (pg_temp.test_id('other_class'), pg_temp.test_id('school'), 'Year 4', '4'),
       (pg_temp.test_id('foreign_class'), pg_temp.test_id('foreign_school'), 'Year 3', '3');
INSERT INTO public.streams(id, class_id, name)
VALUES (pg_temp.test_id('blue'), pg_temp.test_id('class'), 'Blue'),
       (pg_temp.test_id('red'), pg_temp.test_id('class'), 'Red');

INSERT INTO public.people(id, auth_user_id, first_name, last_name)
SELECT pg_temp.test_id(person), CASE WHEN usr IS NULL THEN NULL ELSE pg_temp.test_id(usr) END, first_name, 'Privacy Test'
FROM (VALUES
  ('teacher_person', 'teacher_user', 'Assigned'), ('expired_person', 'expired_user', 'Former'),
  ('future_person', 'future_user', 'Future'), ('unassigned_person', 'unassigned_user', 'Unassigned'),
  ('parent_person', 'parent_user', 'Parent'), ('own_person', NULL, 'Own'),
  ('other_person', NULL, 'Other stream'), ('other_class_person', NULL, 'Other class'), ('foreign_person', NULL, 'Other school')
) AS seeds(person, usr, first_name);
INSERT INTO public.employees(id, person_id, school_id, employee_number)
SELECT pg_temp.test_id(employee), pg_temp.test_id(person), pg_temp.test_id('school'), pg_temp.test_id(employee)::text
FROM (VALUES ('teacher_employee', 'teacher_person'), ('expired_employee', 'expired_person'),
             ('future_employee', 'future_person'), ('unassigned_employee', 'unassigned_person')) seeds(employee, person);
INSERT INTO public.user_roles(user_id, school_id, role_id)
SELECT pg_temp.test_id(usr), pg_temp.test_id('school'), role
FROM (VALUES ('teacher_user', 'teacher'), ('expired_user', 'teacher'), ('future_user', 'teacher'),
             ('unassigned_user', 'teacher'), ('parent_user', 'parent'), ('bursar_user', 'bursar')) seeds(usr, role);
INSERT INTO public.class_teachers(school_id, class_id, stream_id, teacher_id, effective_from, effective_to)
VALUES
  (pg_temp.test_id('school'), pg_temp.test_id('class'), pg_temp.test_id('blue'), pg_temp.test_id('expired_employee'), CURRENT_DATE - 20, CURRENT_DATE),
  (pg_temp.test_id('school'), pg_temp.test_id('class'), pg_temp.test_id('blue'), pg_temp.test_id('teacher_employee'), CURRENT_DATE, CURRENT_DATE + 5),
  (pg_temp.test_id('school'), pg_temp.test_id('class'), pg_temp.test_id('blue'), pg_temp.test_id('future_employee'), CURRENT_DATE + 5, NULL);
INSERT INTO public.students(id, person_id, admission_number)
SELECT pg_temp.test_id(pupil), pg_temp.test_id(person), pg_temp.test_id(pupil)::text
FROM (VALUES ('own_pupil', 'own_person'), ('other_pupil', 'other_person'),
             ('other_class_pupil', 'other_class_person'), ('foreign_pupil', 'foreign_person')) seeds(pupil, person);
INSERT INTO public.student_enrolments(student_id, school_id, academic_year_id, class_id, stream_id, start_date)
VALUES
  (pg_temp.test_id('own_pupil'), pg_temp.test_id('school'), pg_temp.test_id('year'), pg_temp.test_id('class'), pg_temp.test_id('blue'), CURRENT_DATE - 10),
  (pg_temp.test_id('other_pupil'), pg_temp.test_id('school'), pg_temp.test_id('year'), pg_temp.test_id('class'), pg_temp.test_id('red'), CURRENT_DATE - 10),
  (pg_temp.test_id('other_class_pupil'), pg_temp.test_id('school'), pg_temp.test_id('year'), pg_temp.test_id('other_class'), NULL, CURRENT_DATE - 10),
  (pg_temp.test_id('foreign_pupil'), pg_temp.test_id('foreign_school'), pg_temp.test_id('foreign_year'), pg_temp.test_id('foreign_class'), NULL, CURRENT_DATE - 10);
INSERT INTO public.student_guardians(student_id, guardian_person_id, relationship)
VALUES (pg_temp.test_id('own_pupil'), pg_temp.test_id('parent_person'), 'parent'),
       (pg_temp.test_id('other_class_pupil'), pg_temp.test_id('teacher_person'), 'parent');
INSERT INTO public.school_activities(id, school_id, academic_year_id, term_id, name, category, is_paid, fee_amount)
VALUES (pg_temp.test_id('club'), pg_temp.test_id('school'), pg_temp.test_id('year'), pg_temp.test_id('term'), 'Football privacy test', 'sports', true, 250000),
       (pg_temp.test_id('foreign_club'), pg_temp.test_id('foreign_school'), pg_temp.test_id('foreign_year'), pg_temp.test_id('foreign_term'), 'Foreign privacy test', 'sports', false, 0);
INSERT INTO public.activity_enrolments(school_id, activity_id, student_id)
VALUES (pg_temp.test_id('school'), pg_temp.test_id('club'), pg_temp.test_id('own_pupil')),
       (pg_temp.test_id('school'), pg_temp.test_id('club'), pg_temp.test_id('other_pupil')),
       (pg_temp.test_id('school'), pg_temp.test_id('club'), pg_temp.test_id('other_class_pupil')),
       (pg_temp.test_id('foreign_school'), pg_temp.test_id('foreign_club'), pg_temp.test_id('foreign_pupil'));
INSERT INTO public.activity_clearances(school_id, activity_id, student_id, status, basis, operational_note)
VALUES (pg_temp.test_id('school'), pg_temp.test_id('club'), pg_temp.test_id('own_pupil'), 'cleared', 'promise_to_pay', 'PRIVATE_FINANCE_COMMITMENT');

SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.require((SELECT count(*) = 1 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'teacher gets only own-stream pupil');
SELECT pg_temp.require((SELECT bool_and(student_id = pg_temp.test_id('own_pupil')) FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'teacher excludes other class and stream');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('foreign_school'), NULL, NULL, NULL, 'class')), 'teacher cannot cross school');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, pg_temp.test_id('other_pupil'), NULL, 'class')), 'explicit unassigned pupil filter does not bypass scope');
SELECT pg_temp.require((SELECT enrolled_count = 1 FROM public.get_activity_membership_activities(pg_temp.test_id('school'))), 'activity count is own-class only');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.activity_clearances WHERE school_id = pg_temp.test_id('school')), 'teacher direct financial clearance read is denied');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.activity_enrolments WHERE school_id = pg_temp.test_id('school')), 'teacher cannot read raw charge links');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.school_activities WHERE school_id = pg_temp.test_id('school')), 'teacher cannot read raw prices');
DO $$
DECLARE changed INTEGER;
BEGIN
  UPDATE public.activity_clearances SET operational_note = 'should_not_write'
  WHERE school_id = pg_temp.test_id('school');
  GET DIAGNOSTICS changed = ROW_COUNT;
  PERFORM pg_temp.require(changed = 0, 'teacher cannot alter financial clearance');
EXCEPTION WHEN insufficient_privilege THEN
  NULL; -- Either a table-grant denial or zero writable RLS rows is a denial.
END;
$$;
SELECT pg_temp.require((SELECT bool_and(NOT (to_jsonb(m) ?| ARRAY['basis','clearance_status','operational_note','charge_id','fee_amount'])) FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class') m), 'teacher RPC has no finance fields');

SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('expired_user')::text, true);
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'expired assignment ending today is no longer authorised');
SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('future_user')::text, true);
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'future assignment does not authorise today');
SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('unassigned_user')::text, true);
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'no class assignment gives no memberships');

SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('teacher_user')::text, true);
SELECT pg_temp.require((SELECT bool_and(student_id = pg_temp.test_id('other_class_pupil')) FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'family')), 'teacher who is also a parent sees only own child in family view');

SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('parent_user')::text, true);
SELECT pg_temp.require((SELECT count(*) = 1 FROM public.get_activity_memberships(pg_temp.test_id('school'))), 'parent gets own child only');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, pg_temp.test_id('other_pupil'))), 'parent cannot choose another child');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('foreign_school'))), 'parent cannot cross school');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.activity_clearances WHERE school_id = pg_temp.test_id('school')), 'parent cannot read private clearance notes');
SELECT pg_temp.require((SELECT bool_and(NOT (to_jsonb(m) ?| ARRAY['basis','operational_note','charge_id','fee_amount'])) FROM public.get_activity_memberships(pg_temp.test_id('school')) m), 'parent RPC has membership only');

SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('bursar_user')::text, true);
SELECT pg_temp.require((SELECT count(*) = 3 FROM public.get_activity_memberships(pg_temp.test_id('school'))), 'finance keeps school-wide roster');
SELECT pg_temp.require((SELECT count(*) = 1 FROM public.activity_clearances WHERE school_id = pg_temp.test_id('school') AND basis = 'promise_to_pay' AND operational_note = 'PRIVATE_FINANCE_COMMITMENT'), 'finance keeps actual basis and private note');
SELECT pg_temp.require((SELECT count(*) = 3 FROM public.activity_enrolments WHERE school_id = pg_temp.test_id('school')), 'finance enrolment workflow remains readable');
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.activity_enrolments WHERE school_id = pg_temp.test_id('foreign_school')), 'finance remains tenant-scoped');

RESET ROLE;
UPDATE public.student_enrolments SET start_date = CURRENT_DATE + 1 WHERE student_id = pg_temp.test_id('own_pupil');
SELECT set_config('request.jwt.claim.sub', pg_temp.test_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'future pupil enrolment gives no current membership');
RESET ROLE;
UPDATE public.student_enrolments SET start_date = CURRENT_DATE - 10, end_date = CURRENT_DATE - 1 WHERE student_id = pg_temp.test_id('own_pupil');
SET LOCAL ROLE authenticated;
SELECT pg_temp.require((SELECT count(*) = 0 FROM public.get_activity_memberships(pg_temp.test_id('school'), NULL, NULL, NULL, 'class')), 'ended pupil enrolment gives no membership');

RESET ROLE;
SELECT pg_temp.require(NOT has_function_privilege('anon', 'public.get_activity_memberships(uuid,uuid,uuid,uuid,text)', 'EXECUTE'), 'anonymous RPC execute denied');
SELECT pg_temp.require(NOT has_function_privilege('anon', 'public.get_activity_membership_activities(uuid,uuid,text)', 'EXECUTE'), 'anonymous summary RPC execute denied');
ROLLBACK;
