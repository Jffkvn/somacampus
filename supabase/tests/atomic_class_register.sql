-- Atomic daily register regression probe: psql -v ON_ERROR_STOP=1 -f this_file.sql.
-- Run only after reviewed migration 20261013000004, with authorised DB access.
-- Synthetic random school/staff/pupil fixtures only. Entire probe ROLLBACKs.
-- Includes a transaction-local failure trigger restricted to one synthetic pupil,
-- to prove that a later per-pupil DB error rolls back earlier records + session.
BEGIN;
SET LOCAL statement_timeout = '10s';

CREATE TEMP TABLE atomic_register_ids (name TEXT PRIMARY KEY, id UUID NOT NULL) ON COMMIT DROP;
INSERT INTO atomic_register_ids(name, id)
SELECT name, gen_random_uuid() FROM unnest(ARRAY[
  'school', 'foreign_school', 'year', 'foreign_year', 'term', 'foreign_term',
  'class', 'other_class', 'foreign_class', 'blue', 'red', 'club', 'foreign_club',
  'teacher_user', 'expired_user', 'future_user', 'unassigned_user', 'parent_user', 'bursar_user',
  'teacher_person', 'expired_person', 'future_person', 'unassigned_person', 'parent_person',
  'teacher_employee', 'expired_employee', 'future_employee', 'unassigned_employee',
  'own_person', 'other_person', 'other_class_person', 'foreign_person',
  'own_pupil', 'other_pupil', 'other_class_pupil', 'foreign_pupil',
  'second_pupil', 'second_person', 'principal_user', 'principal_person', 'principal_employee', 'subject'
]) AS keys(name);
GRANT SELECT ON atomic_register_ids TO authenticated;

CREATE FUNCTION pg_temp.register_id(p_name TEXT) RETURNS UUID LANGUAGE sql AS $$
  SELECT id FROM atomic_register_ids WHERE name = p_name;
$$;
CREATE FUNCTION pg_temp.register_require(p_ok BOOLEAN, p_message TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %', p_message; END IF;
END;
$$;

INSERT INTO public.schools(id, name, code)
VALUES (pg_temp.register_id('school'), 'Atomic register isolated school', pg_temp.register_id('school')::text),
       (pg_temp.register_id('foreign_school'), 'Atomic register other school', pg_temp.register_id('foreign_school')::text);
INSERT INTO public.academic_years(id, school_id, name, start_date, end_date)
VALUES (pg_temp.register_id('year'), pg_temp.register_id('school'), 'Register test', CURRENT_DATE - 100, CURRENT_DATE + 100),
       (pg_temp.register_id('foreign_year'), pg_temp.register_id('foreign_school'), 'Register test', CURRENT_DATE - 100, CURRENT_DATE + 100);
INSERT INTO public.terms(id, academic_year_id, name, term_number, start_date, end_date)
VALUES (pg_temp.register_id('term'), pg_temp.register_id('year'), 'Register test', 1, CURRENT_DATE - 100, CURRENT_DATE + 100),
       (pg_temp.register_id('foreign_term'), pg_temp.register_id('foreign_year'), 'Register test', 1, CURRENT_DATE - 100, CURRENT_DATE + 100);
INSERT INTO public.classes(id, school_id, name, stage_level)
VALUES (pg_temp.register_id('class'), pg_temp.register_id('school'), 'Year 3', '3'),
       (pg_temp.register_id('other_class'), pg_temp.register_id('school'), 'Year 4', '4'),
       (pg_temp.register_id('foreign_class'), pg_temp.register_id('foreign_school'), 'Year 3', '3');
INSERT INTO public.streams(id, class_id, name)
VALUES (pg_temp.register_id('blue'), pg_temp.register_id('class'), 'Blue'),
       (pg_temp.register_id('red'), pg_temp.register_id('class'), 'Red');

INSERT INTO public.people(id, auth_user_id, first_name, last_name)
SELECT pg_temp.register_id(person), CASE WHEN usr IS NULL THEN NULL ELSE pg_temp.register_id(usr) END, first_name, 'Register Test'
FROM (VALUES
  ('teacher_person', 'teacher_user', 'Assigned'), ('expired_person', 'expired_user', 'Former'),
  ('future_person', 'future_user', 'Future'), ('unassigned_person', 'unassigned_user', 'Unassigned'),
  ('parent_person', 'parent_user', 'Parent'), ('principal_person', 'principal_user', 'Principal'),
  ('second_person', NULL, 'Second'), ('own_person', NULL, 'Own'),
  ('other_person', NULL, 'Other stream'), ('other_class_person', NULL, 'Other class'), ('foreign_person', NULL, 'Other school')
) AS seeds(person, usr, first_name);
INSERT INTO public.employees(id, person_id, school_id, employee_number)
SELECT pg_temp.register_id(employee), pg_temp.register_id(person), pg_temp.register_id('school'), pg_temp.register_id(employee)::text
FROM (VALUES ('teacher_employee', 'teacher_person'), ('expired_employee', 'expired_person'),
             ('future_employee', 'future_person'), ('unassigned_employee', 'unassigned_person'), ('principal_employee', 'principal_person')) seeds(employee, person);
INSERT INTO public.user_roles(user_id, school_id, role_id)
SELECT pg_temp.register_id(usr), pg_temp.register_id('school'), role
FROM (VALUES ('teacher_user', 'teacher'), ('expired_user', 'teacher'), ('future_user', 'teacher'),
             ('unassigned_user', 'teacher'), ('parent_user', 'parent'), ('bursar_user', 'bursar'), ('principal_user', 'principal')) seeds(usr, role);
INSERT INTO public.class_teachers(school_id, class_id, stream_id, teacher_id, effective_from, effective_to)
VALUES
  (pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('expired_employee'), CURRENT_DATE - 20, CURRENT_DATE),
  (pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('teacher_employee'), CURRENT_DATE, CURRENT_DATE + 5),
  (pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('future_employee'), CURRENT_DATE + 5, NULL);
INSERT INTO public.students(id, person_id, admission_number)
SELECT pg_temp.register_id(pupil), pg_temp.register_id(person), pg_temp.register_id(pupil)::text
FROM (VALUES ('own_pupil', 'own_person'), ('other_pupil', 'other_person'),
             ('other_class_pupil', 'other_class_person'), ('foreign_pupil', 'foreign_person'), ('second_pupil', 'second_person')) seeds(pupil, person);
INSERT INTO public.student_enrolments(student_id, school_id, academic_year_id, class_id, stream_id, start_date)
VALUES
  (pg_temp.register_id('own_pupil'), pg_temp.register_id('school'), pg_temp.register_id('year'), pg_temp.register_id('class'), pg_temp.register_id('blue'), CURRENT_DATE - 10),
  (pg_temp.register_id('other_pupil'), pg_temp.register_id('school'), pg_temp.register_id('year'), pg_temp.register_id('class'), pg_temp.register_id('red'), CURRENT_DATE - 10),
  (pg_temp.register_id('other_class_pupil'), pg_temp.register_id('school'), pg_temp.register_id('year'), pg_temp.register_id('other_class'), NULL, CURRENT_DATE - 10),
  (pg_temp.register_id('second_pupil'), pg_temp.register_id('school'), pg_temp.register_id('year'), pg_temp.register_id('class'), pg_temp.register_id('blue'), CURRENT_DATE - 10),
  (pg_temp.register_id('foreign_pupil'), pg_temp.register_id('foreign_school'), pg_temp.register_id('foreign_year'), pg_temp.register_id('foreign_class'), NULL, CURRENT_DATE - 10);

CREATE FUNCTION pg_temp.register_records(p_first TEXT DEFAULT 'present', p_second TEXT DEFAULT 'absent', p_reason TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_array(
    jsonb_build_object('student_id', pg_temp.register_id('own_pupil'), 'status', p_first, 'remarks', p_reason),
    jsonb_build_object('student_id', pg_temp.register_id('second_pupil'), 'status', p_second)
  );
$$;
CREATE FUNCTION pg_temp.register_save(p_records JSONB, p_date DATE DEFAULT CURRENT_DATE)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT public.record_daily_class_attendance_atomic(
    pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'),
    p_date, pg_temp.register_id('teacher_employee'), pg_temp.register_id('teacher_employee'), p_records
  );
$$;
CREATE FUNCTION pg_temp.register_denied(p_statement TEXT, p_sqlstate TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_statement;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_sqlstate THEN RETURN; END IF;
    RAISE EXCEPTION 'Expected denial SQLSTATE %, received %: %', p_sqlstate, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'Expected denial did not occur: %', p_sqlstate;
END;
$$;

-- Denied payloads cannot create even a partial session.
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)',
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.register_id('other_pupil'), 'status', 'present'))), '22023');
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)',
  jsonb_build_array(jsonb_build_object('student_id', pg_temp.register_id('foreign_pupil'), 'status', 'present'))), '22023');
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)',
  pg_temp.register_records() || jsonb_build_array(jsonb_build_object('student_id', pg_temp.register_id('own_pupil'), 'status', 'present'))), '22023');
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)', pg_temp.register_records('invalid')), '22023');
SELECT pg_temp.register_denied('SELECT pg_temp.register_save(''[{"status":"present"}]''::jsonb)', '22023');
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)', pg_temp.register_records() - 1), '22023');
SELECT pg_temp.register_require((SELECT count(*) = 0 FROM public.student_attendance_sessions WHERE school_id = pg_temp.register_id('school')), 'invalid/incomplete/duplicate inputs leave no session');

-- Valid first write and idempotent repeat preserve two records and actual totals.
SELECT pg_temp.register_require((pg_temp.register_save(pg_temp.register_records())->>'total_students')::int = 2, 'valid register returns saved roster count');
SELECT pg_temp.register_require((pg_temp.register_save(pg_temp.register_records())->>'present_count')::int = 1, 'valid register returns actual present count');
SELECT pg_temp.register_require((SELECT count(*) = 1 FROM public.student_attendance_sessions WHERE school_id = pg_temp.register_id('school')), 'repeated save uses one session');
SELECT pg_temp.register_require((SELECT count(*) = 2 FROM public.student_attendance_records WHERE school_id = pg_temp.register_id('school')), 'repeated save never duplicates pupil rows');
SELECT pg_temp.register_require((SELECT bool_and(recorded_by = pg_temp.register_id('teacher_employee')) FROM public.student_attendance_records WHERE school_id = pg_temp.register_id('school')), 'records use authenticated real employee');
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)', pg_temp.register_records('late')), '22023');
SELECT pg_temp.register_require((SELECT present_count = 1 AND late_count = 0 FROM public.student_attendance_sessions WHERE school_id = pg_temp.register_id('school')), 'reasonless correction leaves previous totals unchanged');
SELECT pg_temp.register_require((pg_temp.register_save(pg_temp.register_records('late', 'absent', 'Arrived after clinic visit'))->>'late_count')::int = 1, 'reasoned correction updates saved counts');
SELECT pg_temp.register_require((SELECT count(*) = 1 FROM public.student_attendance_audit_logs WHERE session_id IN (SELECT id FROM public.student_attendance_sessions WHERE school_id = pg_temp.register_id('school')) AND previous_status = 'present' AND new_status = 'late' AND changed_by_teacher_id = pg_temp.register_id('teacher_employee') AND reason = 'Arrived after clinic visit'), 'correction keeps existing audit trigger and real recorder');

-- Real identity + tenant + responsibility checks precede a save.
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('foreign_school'), pg_temp.register_id('foreign_class'), NULL, pg_temp.register_id('teacher_employee'), pg_temp.register_id('teacher_employee'), pg_temp.register_records()), '42501');
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('school'), pg_temp.register_id('other_class'), NULL, pg_temp.register_id('teacher_employee'), pg_temp.register_id('teacher_employee'), pg_temp.register_records()), '42501');
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('unassigned_employee'), pg_temp.register_id('teacher_employee'), pg_temp.register_records()), '42501');
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('teacher_employee'), pg_temp.register_id('expired_employee'), pg_temp.register_records()), '42501');
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('unassigned_user')::text, true);
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('teacher_employee'), pg_temp.register_id('unassigned_employee'), pg_temp.register_records()), '42501');
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('expired_user')::text, true);
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('teacher_employee'), pg_temp.register_id('expired_employee'), pg_temp.register_records()), '42501');
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('parent_user')::text, true);
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb)', pg_temp.register_records()), '42501');

-- Leadership may cover the class, but must still record under its real employee.
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('principal_user')::text, true);
SELECT pg_temp.register_require((public.record_daily_class_attendance_atomic(
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), CURRENT_DATE,
  pg_temp.register_id('teacher_employee'), pg_temp.register_id('principal_employee'),
  pg_temp.register_records('late', 'absent', 'Arrived after clinic visit')) ->> 'recorded_by_teacher_id')::uuid = pg_temp.register_id('principal_employee'), 'principal coverage uses principal employee');

-- Live subject allocation permits coverage; a superseded allocation does not.
RESET ROLE;
INSERT INTO public.subjects(id, school_id, name, code) VALUES (pg_temp.register_id('subject'), pg_temp.register_id('school'), 'Science', 'REGPROBE');
INSERT INTO public.teacher_official_subjects(school_id, teacher_id, subject_id)
VALUES (pg_temp.register_id('school'), pg_temp.register_id('unassigned_employee'), pg_temp.register_id('subject'));
INSERT INTO public.subject_teachers(school_id, class_id, stream_id, subject_id, teacher_id, effective_from)
VALUES (pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('subject'), pg_temp.register_id('unassigned_employee'), CURRENT_DATE - 3);
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('unassigned_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.register_require((public.record_daily_class_attendance_atomic(
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), CURRENT_DATE,
  pg_temp.register_id('teacher_employee'), pg_temp.register_id('unassigned_employee'),
  pg_temp.register_records('late', 'absent', 'Arrived after clinic visit')) ->> 'recorded_by_teacher_id')::uuid = pg_temp.register_id('unassigned_employee'), 'active subject teacher coverage is retained');
RESET ROLE;
UPDATE public.subject_teachers SET superseded_at = now() WHERE teacher_id = pg_temp.register_id('unassigned_employee');
SET LOCAL ROLE authenticated;
SELECT pg_temp.register_denied(format('SELECT public.record_daily_class_attendance_atomic(%L,%L,%L,CURRENT_DATE,%L,%L,%L::jsonb)',
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), pg_temp.register_id('teacher_employee'), pg_temp.register_id('unassigned_employee'), pg_temp.register_records()), '42501');

-- Historical dates use enrolment windows, even for a withdrawn pupil, and the
-- class teacher who was responsible on that earlier date remains the snapshot.
RESET ROLE;
UPDATE public.student_enrolments SET status = 'withdrawn', end_date = CURRENT_DATE - 1
WHERE student_id = pg_temp.register_id('own_pupil');
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('expired_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.register_require((public.record_daily_class_attendance_atomic(
  pg_temp.register_id('school'), pg_temp.register_id('class'), pg_temp.register_id('blue'), CURRENT_DATE - 1,
  pg_temp.register_id('expired_employee'), pg_temp.register_id('expired_employee'),
  pg_temp.register_records()) ->> 'total_students')::int = 2, 'historical register retains withdrawn pupil enrolled on that date');
RESET ROLE;
UPDATE public.student_enrolments SET status = 'active', end_date = NULL, start_date = CURRENT_DATE + 2
WHERE student_id = pg_temp.register_id('own_pupil');
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb,CURRENT_DATE + 1)', pg_temp.register_records()), '22023');
RESET ROLE;
UPDATE public.student_enrolments SET start_date = CURRENT_DATE - 10
WHERE student_id = pg_temp.register_id('own_pupil');

-- Fail on the second genuine pupil write, after the first row and session exist
-- inside the RPC, then verify PostgreSQL has rolled the entire RPC back.
RESET ROLE;
CREATE FUNCTION pg_temp.fail_synthetic_register_pupil() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.student_id::text = current_setting('somacampus.test.fail_pupil', true)
    AND NEW.date::text = current_setting('somacampus.test.fail_date', true) THEN
    RAISE EXCEPTION 'Synthetic per-pupil write rejected' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER test_atomic_register_rejected_pupil
  BEFORE INSERT ON public.student_attendance_records
  FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_synthetic_register_pupil();
SELECT set_config('somacampus.test.fail_pupil', pg_temp.register_id('second_pupil')::text, true);
SELECT set_config('somacampus.test.fail_date', (CURRENT_DATE + 1)::text, true);
SELECT set_config('request.jwt.claim.sub', pg_temp.register_id('teacher_user')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.register_denied(format('SELECT pg_temp.register_save(%L::jsonb,CURRENT_DATE + 1)', pg_temp.register_records()), '23514');
SELECT pg_temp.register_require((SELECT count(*) = 0 FROM public.student_attendance_sessions WHERE school_id = pg_temp.register_id('school') AND date = CURRENT_DATE + 1), 'per-pupil error rolls back session insertion');
SELECT pg_temp.register_require((SELECT count(*) = 0 FROM public.student_attendance_records WHERE school_id = pg_temp.register_id('school') AND date = CURRENT_DATE + 1), 'per-pupil error rolls back earlier pupil record');

RESET ROLE;
SELECT pg_temp.register_require(NOT has_function_privilege('anon', 'public.record_daily_class_attendance_atomic(uuid,uuid,uuid,date,uuid,uuid,jsonb,jsonb)', 'EXECUTE'), 'anonymous execution denied');
ROLLBACK;
