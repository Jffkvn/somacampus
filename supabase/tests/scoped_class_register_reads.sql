-- Scoped attendance SELECT regression probe (after migrations 04 and 06).
-- psql -v ON_ERROR_STOP=1 -f this_file.sql. Isolated random fixtures only.
-- Every mutation/policy fixture ROLLBACKs. No real child/staff records used.
BEGIN;
SET LOCAL statement_timeout = '10s';

CREATE TEMP TABLE class_register_read_ids (name TEXT PRIMARY KEY, id UUID NOT NULL) ON COMMIT DROP;
INSERT INTO class_register_read_ids(name, id)
SELECT name, gen_random_uuid() FROM unnest(ARRAY[
  'school', 'foreign_school', 'year', 'foreign_year', 'term', 'foreign_term',
  'class', 'other_class', 'foreign_class', 'blue', 'red', 'club', 'foreign_club',
  'teacher_user', 'expired_user', 'future_user', 'unassigned_user', 'parent_user', 'bursar_user',
  'teacher_person', 'expired_person', 'future_person', 'unassigned_person', 'parent_person',
  'teacher_employee', 'expired_employee', 'future_employee', 'unassigned_employee',
  'own_person', 'other_person', 'other_class_person', 'foreign_person',
  'own_pupil', 'other_pupil', 'other_class_pupil', 'foreign_pupil',
  'second_pupil', 'second_person', 'principal_user', 'principal_person', 'principal_employee', 'subject', 'student_user', 'foreign_employee', 'foreign_staff_person', 'foreign_user'
]) AS keys(name);
GRANT SELECT ON class_register_read_ids TO authenticated;

CREATE FUNCTION pg_temp.read_id(p_name TEXT) RETURNS UUID LANGUAGE sql AS $$
  SELECT id FROM class_register_read_ids WHERE name = p_name;
$$;
CREATE FUNCTION pg_temp.read_require(p_ok BOOLEAN, p_message TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %', p_message; END IF;
END;
$$;

INSERT INTO public.schools(id, name, code)
VALUES (pg_temp.read_id('school'), 'Atomic register isolated school', pg_temp.read_id('school')::text),
       (pg_temp.read_id('foreign_school'), 'Atomic register other school', pg_temp.read_id('foreign_school')::text);
INSERT INTO public.academic_years(id, school_id, name, start_date, end_date)
VALUES (pg_temp.read_id('year'), pg_temp.read_id('school'), 'Register test', CURRENT_DATE - 100, CURRENT_DATE + 100),
       (pg_temp.read_id('foreign_year'), pg_temp.read_id('foreign_school'), 'Register test', CURRENT_DATE - 100, CURRENT_DATE + 100);
INSERT INTO public.terms(id, academic_year_id, name, term_number, start_date, end_date)
VALUES (pg_temp.read_id('term'), pg_temp.read_id('year'), 'Register test', 1, CURRENT_DATE - 100, CURRENT_DATE + 100),
       (pg_temp.read_id('foreign_term'), pg_temp.read_id('foreign_year'), 'Register test', 1, CURRENT_DATE - 100, CURRENT_DATE + 100);
INSERT INTO public.classes(id, school_id, name, stage_level)
VALUES (pg_temp.read_id('class'), pg_temp.read_id('school'), 'Year 3', '3'),
       (pg_temp.read_id('other_class'), pg_temp.read_id('school'), 'Year 4', '4'),
       (pg_temp.read_id('foreign_class'), pg_temp.read_id('foreign_school'), 'Year 3', '3');
INSERT INTO public.streams(id, class_id, name)
VALUES (pg_temp.read_id('blue'), pg_temp.read_id('class'), 'Blue'),
       (pg_temp.read_id('red'), pg_temp.read_id('class'), 'Red');

INSERT INTO public.people(id, auth_user_id, first_name, last_name)
SELECT pg_temp.read_id(person), CASE WHEN usr IS NULL THEN NULL ELSE pg_temp.read_id(usr) END, first_name, 'Register Test'
FROM (VALUES
  ('teacher_person', 'teacher_user', 'Assigned'), ('expired_person', 'expired_user', 'Former'),
  ('future_person', 'future_user', 'Future'), ('unassigned_person', 'unassigned_user', 'Unassigned'),
  ('parent_person', 'parent_user', 'Parent'), ('principal_person', 'principal_user', 'Principal'),
  ('second_person', NULL, 'Second'), ('own_person', NULL, 'Own'),
  ('other_person', NULL, 'Other stream'), ('other_class_person', NULL, 'Other class'), ('foreign_person', NULL, 'Other school')
) AS seeds(person, usr, first_name);
INSERT INTO public.employees(id, person_id, school_id, employee_number)
SELECT pg_temp.read_id(employee), pg_temp.read_id(person), pg_temp.read_id('school'), pg_temp.read_id(employee)::text
FROM (VALUES ('teacher_employee', 'teacher_person'), ('expired_employee', 'expired_person'),
             ('future_employee', 'future_person'), ('unassigned_employee', 'unassigned_person'), ('principal_employee', 'principal_person')) seeds(employee, person);
INSERT INTO public.user_roles(user_id, school_id, role_id)
SELECT pg_temp.read_id(usr), pg_temp.read_id('school'), role
FROM (VALUES ('teacher_user', 'teacher'), ('expired_user', 'teacher'), ('future_user', 'teacher'),
             ('unassigned_user', 'teacher'), ('parent_user', 'parent'), ('bursar_user', 'bursar'), ('principal_user', 'principal')) seeds(usr, role);
INSERT INTO public.class_teachers(school_id, class_id, stream_id, teacher_id, effective_from, effective_to)
VALUES
  (pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('blue'), pg_temp.read_id('expired_employee'), CURRENT_DATE - 20, CURRENT_DATE),
  (pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('blue'), pg_temp.read_id('teacher_employee'), CURRENT_DATE, CURRENT_DATE + 5),
  (pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('blue'), pg_temp.read_id('future_employee'), CURRENT_DATE + 5, NULL);
INSERT INTO public.students(id, person_id, admission_number)
SELECT pg_temp.read_id(pupil), pg_temp.read_id(person), pg_temp.read_id(pupil)::text
FROM (VALUES ('own_pupil', 'own_person'), ('other_pupil', 'other_person'),
             ('other_class_pupil', 'other_class_person'), ('foreign_pupil', 'foreign_person'), ('second_pupil', 'second_person')) seeds(pupil, person);
INSERT INTO public.student_enrolments(student_id, school_id, academic_year_id, class_id, stream_id, start_date)
VALUES
  (pg_temp.read_id('own_pupil'), pg_temp.read_id('school'), pg_temp.read_id('year'), pg_temp.read_id('class'), pg_temp.read_id('blue'), CURRENT_DATE - 10),
  (pg_temp.read_id('other_pupil'), pg_temp.read_id('school'), pg_temp.read_id('year'), pg_temp.read_id('class'), pg_temp.read_id('red'), CURRENT_DATE - 10),
  (pg_temp.read_id('other_class_pupil'), pg_temp.read_id('school'), pg_temp.read_id('year'), pg_temp.read_id('other_class'), NULL, CURRENT_DATE - 10),
  (pg_temp.read_id('second_pupil'), pg_temp.read_id('school'), pg_temp.read_id('year'), pg_temp.read_id('class'), pg_temp.read_id('blue'), CURRENT_DATE - 10),
  (pg_temp.read_id('foreign_pupil'), pg_temp.read_id('foreign_school'), pg_temp.read_id('foreign_year'), pg_temp.read_id('foreign_class'), NULL, CURRENT_DATE - 10);

UPDATE public.people SET auth_user_id = pg_temp.read_id('student_user') WHERE id = pg_temp.read_id('own_person');
INSERT INTO public.user_roles(user_id, school_id, role_id)
VALUES (pg_temp.read_id('student_user'), pg_temp.read_id('school'), 'student');
INSERT INTO public.student_guardians(student_id, guardian_person_id, relationship)
VALUES (pg_temp.read_id('own_pupil'), pg_temp.read_id('parent_person'), 'parent');
INSERT INTO public.people(id, auth_user_id, first_name, last_name)
VALUES (pg_temp.read_id('foreign_staff_person'), pg_temp.read_id('foreign_user'), 'Foreign', 'Read Probe');
INSERT INTO public.employees(id, person_id, school_id, employee_number)
VALUES (pg_temp.read_id('foreign_employee'), pg_temp.read_id('foreign_staff_person'), pg_temp.read_id('foreign_school'), pg_temp.read_id('foreign_employee')::text);
INSERT INTO public.user_roles(user_id, school_id, role_id)
VALUES (pg_temp.read_id('foreign_user'), pg_temp.read_id('foreign_school'), 'teacher');
INSERT INTO public.class_teachers(school_id, class_id, stream_id, teacher_id, effective_from)
VALUES (pg_temp.read_id('school'), pg_temp.read_id('other_class'), NULL, pg_temp.read_id('principal_employee'), CURRENT_DATE - 10),
       (pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('red'), pg_temp.read_id('principal_employee'), CURRENT_DATE - 10),
       (pg_temp.read_id('foreign_school'), pg_temp.read_id('foreign_class'), NULL, pg_temp.read_id('foreign_employee'), CURRENT_DATE - 10);

-- Build legitimate synthetic registers. Teacher's stream has two pupils,
-- with one audit correction; the other stream/class/school have one each.
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT public.record_daily_class_attendance_atomic(
  pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('blue'), CURRENT_DATE,
  pg_temp.read_id('teacher_employee'), pg_temp.read_id('teacher_employee'),
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.read_id('own_pupil'), 'status', 'present'),
                   jsonb_build_object('student_id', pg_temp.read_id('second_pupil'), 'status', 'absent')));
SELECT public.record_daily_class_attendance_atomic(
  pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('blue'), CURRENT_DATE,
  pg_temp.read_id('teacher_employee'), pg_temp.read_id('teacher_employee'),
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.read_id('own_pupil'), 'status', 'late', 'correction_reason', 'PRIVATE_STAFF_AUDIT_REASON'),
                   jsonb_build_object('student_id', pg_temp.read_id('second_pupil'), 'status', 'absent')));
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('principal_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT public.record_daily_class_attendance_atomic(
  pg_temp.read_id('school'), pg_temp.read_id('other_class'), NULL, CURRENT_DATE,
  pg_temp.read_id('principal_employee'), pg_temp.read_id('principal_employee'),
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.read_id('other_class_pupil'), 'status', 'present')));
SELECT public.record_daily_class_attendance_atomic(
  pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('red'), CURRENT_DATE,
  pg_temp.read_id('principal_employee'), pg_temp.read_id('principal_employee'),
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.read_id('other_pupil'), 'status', 'present')));
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('foreign_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT public.record_daily_class_attendance_atomic(
  pg_temp.read_id('foreign_school'), pg_temp.read_id('foreign_class'), NULL, CURRENT_DATE,
  pg_temp.read_id('foreign_employee'), pg_temp.read_id('foreign_employee'),
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.read_id('foreign_pupil'), 'status', 'present')));
RESET ROLE;

-- Legacy pupil rows may predate stream_id while their session has a stream.
-- Reading must derive its real scope instead of losing legitimate history.
UPDATE public.student_attendance_records SET stream_id = NULL
WHERE student_id = pg_temp.read_id('own_pupil') AND school_id = pg_temp.read_id('school');

-- Simulate forgotten permissive policies; restrictive SELECT must still win.
CREATE POLICY test_stale_permissive_attendance_read ON public.student_attendance_records
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
CREATE POLICY test_stale_permissive_attendance_read ON public.student_attendance_sessions
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
CREATE POLICY test_stale_permissive_attendance_read ON public.student_attendance_audit_logs
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

CREATE FUNCTION pg_temp.expect_read_counts(p_records INTEGER, p_sessions INTEGER, p_audits INTEGER)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.read_require((SELECT count(*) = p_records FROM public.student_attendance_records
    WHERE school_id IN (pg_temp.read_id('school'), pg_temp.read_id('foreign_school'))), 'pupil record read scope');
  PERFORM pg_temp.read_require((SELECT count(*) = p_sessions FROM public.student_attendance_sessions
    WHERE school_id IN (pg_temp.read_id('school'), pg_temp.read_id('foreign_school'))), 'class session totals read scope');
  PERFORM pg_temp.read_require((SELECT count(*) = p_audits FROM public.student_attendance_audit_logs
    WHERE student_id IN (pg_temp.read_id('own_pupil'), pg_temp.read_id('second_pupil'), pg_temp.read_id('other_pupil'), pg_temp.read_id('other_class_pupil'), pg_temp.read_id('foreign_pupil'))), 'staff audit read scope');
END;
$$;

SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_read_counts(2, 1, 1);
SELECT pg_temp.read_require((SELECT count(*) = 0 FROM public.student_attendance_records WHERE school_id = pg_temp.read_id('foreign_school')), 'teacher cross-school denial');
SELECT pg_temp.read_require((SELECT count(*) = 0 FROM public.student_attendance_records WHERE student_id IN (pg_temp.read_id('other_pupil'), pg_temp.read_id('other_class_pupil'))), 'teacher cannot read unassigned stream or class');
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('unassigned_user')::text, true);
SELECT pg_temp.expect_read_counts(0, 0, 0);
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('expired_user')::text, true);
SELECT pg_temp.expect_read_counts(0, 0, 0);
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('future_user')::text, true);
SELECT pg_temp.expect_read_counts(0, 0, 0);

SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('parent_user')::text, true);
SELECT pg_temp.expect_read_counts(1, 0, 0);
SELECT pg_temp.read_require((SELECT bool_and(student_id = pg_temp.read_id('own_pupil')) FROM public.student_attendance_records WHERE school_id = pg_temp.read_id('school')), 'parent gets only linked child');
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('student_user')::text, true);
SELECT pg_temp.expect_read_counts(1, 0, 0);
SELECT pg_temp.read_require((SELECT bool_and(student_id = pg_temp.read_id('own_pupil')) FROM public.student_attendance_records WHERE school_id = pg_temp.read_id('school')), 'student gets only self');
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('principal_user')::text, true);
SELECT pg_temp.expect_read_counts(4, 3, 1);
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('bursar_user')::text, true);
SELECT pg_temp.expect_read_counts(4, 3, 1);
SELECT pg_temp.read_require((SELECT count(*) = 0 FROM public.student_attendance_sessions WHERE school_id = pg_temp.read_id('foreign_school')), 'office cross-school session denial');
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('foreign_user')::text, true);
SELECT pg_temp.expect_read_counts(1, 1, 0);

-- Active subject responsibility retains authorised reads; supersession revokes.
RESET ROLE;
INSERT INTO public.subjects(id, school_id, name, code) VALUES (pg_temp.read_id('subject'), pg_temp.read_id('school'), 'Science', 'READPROBE');
INSERT INTO public.teacher_official_subjects(school_id, teacher_id, subject_id)
VALUES (pg_temp.read_id('school'), pg_temp.read_id('unassigned_employee'), pg_temp.read_id('subject'));
INSERT INTO public.subject_teachers(school_id, class_id, stream_id, subject_id, teacher_id, effective_from)
VALUES (pg_temp.read_id('school'), pg_temp.read_id('class'), pg_temp.read_id('blue'), pg_temp.read_id('subject'), pg_temp.read_id('unassigned_employee'), CURRENT_DATE - 3);
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('unassigned_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_read_counts(2, 1, 1);
RESET ROLE;
UPDATE public.subject_teachers SET superseded_at = now() WHERE teacher_id = pg_temp.read_id('unassigned_employee');
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_read_counts(0, 0, 0);

-- Family/self access also requires an enrolment matching the stored date.
RESET ROLE;
UPDATE public.student_enrolments SET end_date = CURRENT_DATE - 1, status = 'withdrawn'
WHERE student_id = pg_temp.read_id('own_pupil');
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('parent_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_read_counts(0, 0, 0);
SELECT set_config('request.jwt.claim.sub', pg_temp.read_id('student_user')::text, true);
SELECT pg_temp.expect_read_counts(0, 0, 0);

RESET ROLE;
SELECT pg_temp.read_require(NOT has_table_privilege('anon', 'public.student_attendance_records', 'SELECT'), 'anonymous pupil records denied');
SELECT pg_temp.read_require(NOT has_table_privilege('anon', 'public.student_attendance_sessions', 'SELECT'), 'anonymous class totals denied');
SELECT pg_temp.read_require(NOT has_function_privilege('anon', 'public.can_read_class_register_session(uuid,uuid,uuid,date)', 'EXECUTE'), 'anonymous helper execution denied');
ROLLBACK;

