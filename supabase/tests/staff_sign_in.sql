-- Staff sign-in (20261018000001). Rolled back; no real rows change.
-- Proves: only the server links a login to a staff record; the link cannot be set or changed
-- from the app; sign-in history is readable by the school's admin and principal only.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE ss AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() admin_uid, gen_random_uuid() teacher_uid, gen_random_uuid() other_principal_uid,
  gen_random_uuid() new_uid, gen_random_uuid() second_uid,
  gen_random_uuid() new_emp, gen_random_uuid() teacher_emp, gen_random_uuid() new_person, gen_random_uuid() teacher_person;
GRANT SELECT ON ss TO authenticated, service_role;

DO $f$
DECLARE f RECORD;
BEGIN
  SELECT * INTO f FROM ss;
  INSERT INTO public.schools(id,name,code) VALUES (f.school_id,'Sign-in school','QA-'||f.school_id),(f.other_school_id,'Other school','QA-'||f.other_school_id);
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES (f.admin_uid,f.school_id,'admin'),(f.teacher_uid,f.school_id,'teacher'),
    (f.other_principal_uid,f.other_school_id,'principal');
  INSERT INTO public.people(id,first_name,last_name) VALUES (f.new_person,'New','Teacher');
  INSERT INTO public.people(id,auth_user_id,first_name,last_name) VALUES (f.teacher_person,f.teacher_uid,'Existing','Teacher');
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.new_emp,f.new_person,f.school_id,'QA-S1',true),
    (f.teacher_emp,f.teacher_person,f.school_id,'QA-S2',true);
END $f$;

-- 1. The app (a signed-in admin) cannot call the linking function.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT admin_uid FROM ss), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  PERFORM public.attach_staff_sign_in((SELECT new_emp FROM ss), (SELECT new_uid FROM ss), 'teacher', 'new@school.ug', (SELECT admin_uid FROM ss));
  RAISE EXCEPTION 'FAIL: the app could link a sign-in';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: the app cannot call attach_staff_sign_in';
END $t$;

-- 2. The admin cannot attach a login to a staff record by editing people directly.
DO $t$ BEGIN
  UPDATE public.people SET auth_user_id = (SELECT admin_uid FROM ss) WHERE id = (SELECT new_person FROM ss);
  RAISE EXCEPTION 'FAIL: the admin linked their own login to another staff record';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: people.auth_user_id cannot be changed from the app';
END $t$;
DO $t$ BEGIN
  INSERT INTO public.people(first_name,last_name,auth_user_id) VALUES ('Sneaky','Person',(SELECT admin_uid FROM ss));
  RAISE EXCEPTION 'FAIL: a person was inserted with a sign-in link';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: a new person cannot be created already linked to a login';
END $t$;
-- Ordinary edits to a person still work.
DO $t$ DECLARE n INT; BEGIN
  UPDATE public.people SET phone = '0700000000' WHERE id = (SELECT new_person FROM ss);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: the admin could not edit a phone number (% rows)', n; END IF;
  RAISE NOTICE 'PASS: other person details can still be edited';
END $t$;
RESET ROLE;

-- 3. The server links the login, gives it the role, keeps an existing email and logs it.
SET LOCAL ROLE service_role;
SELECT public.attach_staff_sign_in((SELECT new_emp FROM ss), (SELECT new_uid FROM ss), 'teacher', 'new@school.ug', (SELECT admin_uid FROM ss));
DO $t$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM ss;
  IF NOT EXISTS (SELECT 1 FROM public.people WHERE id = f.new_person AND auth_user_id = f.new_uid AND email = 'new@school.ug') THEN
    RAISE EXCEPTION 'FAIL: the login was not linked to the staff record';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = f.new_uid AND school_id = f.school_id AND role_id = 'teacher') THEN
    RAISE EXCEPTION 'FAIL: the role was not given';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.staff_sign_in_events WHERE employee_id = f.new_emp AND action = 'created' AND role_id = 'teacher' AND done_by = f.admin_uid) THEN
    RAISE EXCEPTION 'FAIL: the creation was not logged';
  END IF;
  RAISE NOTICE 'PASS: the server links the login, gives the role and logs who did it';
END $t$;

-- 4. Refusals: a second login for the same person, a login already used, a non-staff role.
DO $t$ BEGIN
  PERFORM public.attach_staff_sign_in((SELECT new_emp FROM ss), (SELECT second_uid FROM ss), 'teacher', 'x@school.ug', (SELECT admin_uid FROM ss));
  RAISE EXCEPTION 'FAIL: a second sign-in was attached';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS: a staff member keeps one sign-in';
END $t$;
DO $t$ BEGIN
  PERFORM public.attach_staff_sign_in((SELECT teacher_emp FROM ss), (SELECT new_uid FROM ss), 'teacher', 'y@school.ug', (SELECT admin_uid FROM ss));
  RAISE EXCEPTION 'FAIL: one login was attached to two people';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS: a login belongs to one person only';
END $t$;
DO $t$ BEGIN
  UPDATE public.people SET auth_user_id = NULL WHERE id = (SELECT teacher_person FROM ss);
  PERFORM public.attach_staff_sign_in((SELECT teacher_emp FROM ss), (SELECT second_uid FROM ss), 'parent', 'z@school.ug', (SELECT admin_uid FROM ss));
  RAISE EXCEPTION 'FAIL: a staff sign-in was given the parent role';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: only staff roles can be given';
END $t$;
UPDATE public.people SET auth_user_id = (SELECT teacher_uid FROM ss) WHERE id = (SELECT teacher_person FROM ss);
RESET ROLE;

-- 5. History is read by the school's admin and principal only.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT admin_uid FROM ss), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  IF (SELECT count(*) FROM public.staff_sign_in_events WHERE employee_id = (SELECT new_emp FROM ss)) <> 1 THEN RAISE EXCEPTION 'FAIL: the admin cannot read the history'; END IF;
  RAISE NOTICE 'PASS: the admin reads the sign-in history';
END $t$;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT teacher_uid FROM ss), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  IF (SELECT count(*) FROM public.staff_sign_in_events WHERE employee_id = (SELECT new_emp FROM ss)) <> 0 THEN RAISE EXCEPTION 'FAIL: a teacher reads the history'; END IF;
  RAISE NOTICE 'PASS: teachers cannot read sign-in history';
END $t$;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_principal_uid FROM ss), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  IF (SELECT count(*) FROM public.staff_sign_in_events WHERE employee_id = (SELECT new_emp FROM ss)) <> 0 THEN RAISE EXCEPTION 'FAIL: another school reads the history'; END IF;
  RAISE NOTICE 'PASS: another school cannot read it';
END $t$;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT admin_uid FROM ss), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  INSERT INTO public.staff_sign_in_events(school_id,employee_id,action,done_by) VALUES ((SELECT school_id FROM ss),(SELECT new_emp FROM ss),'created',(SELECT admin_uid FROM ss));
  RAISE EXCEPTION 'FAIL: the app wrote to the sign-in history';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: only the server writes the history';
END $t$;
RESET ROLE;

ROLLBACK;
