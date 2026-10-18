-- Quiz hand-in date (20261018000002; set through set_learning_quiz_homework_settings since 20261018000003). Rolled back; no real rows change.
-- The class's teacher and the principal can set it; another teacher cannot.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE qd AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() year_id, gen_random_uuid() class_id, gen_random_uuid() subject_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() other_uid, gen_random_uuid() principal_uid,
  gen_random_uuid() teacher_id, gen_random_uuid() other_id, gen_random_uuid() quiz_id;
GRANT SELECT ON qd TO authenticated;

DO $f$
DECLARE f RECORD; pid UUID;
BEGIN
  SELECT * INTO f FROM qd;
  INSERT INTO public.schools(id,name,code) VALUES (f.school_id,'Quiz school','QA-'||f.school_id);
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date) VALUES (f.year_id,f.school_id,'Year','2026-01-01','2026-12-31');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES (f.teacher_uid,f.school_id,'teacher'),(f.other_uid,f.school_id,'teacher'),(f.principal_uid,f.school_id,'principal');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.teacher_uid,'Quiz','Teacher') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.teacher_id,pid,f.school_id,'QA-Q1',true);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.other_uid,'Other','Teacher') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.other_id,pid,f.school_id,'QA-Q2',true);
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES (f.class_id,f.school_id,'Year 4','Year 4');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES (f.subject_id,f.school_id,'Mathematics','MAT');
  INSERT INTO public.teacher_official_subjects(school_id,teacher_id,subject_id,appointed_at) VALUES (f.school_id,f.teacher_id,f.subject_id,CURRENT_DATE - 60);
  INSERT INTO public.teaching_allocations(school_id,academic_year_id,class_id,subject_id,teacher_id,status,allocation_source,effective_from)
    VALUES (f.school_id,f.year_id,f.class_id,f.subject_id,f.teacher_id,'approved','human',CURRENT_DATE - 30);
  INSERT INTO public.learning_quizzes(id,school_id,title,class_id,subject_id,status) VALUES (f.quiz_id,f.school_id,'Fractions quiz',f.class_id,f.subject_id,'draft');
END $f$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT teacher_uid FROM qd), 'role', 'authenticated')::text, true);
SELECT public.set_learning_quiz_homework_settings((SELECT quiz_id FROM qd), DATE '2026-10-23', NULL, NULL, NULL);
DO $t$ BEGIN
  IF (SELECT due_date FROM public.learning_quizzes WHERE id = (SELECT quiz_id FROM qd)) IS DISTINCT FROM DATE '2026-10-23' THEN
    RAISE EXCEPTION 'FAIL: the class teacher could not set the hand-in date';
  END IF;
  RAISE NOTICE 'PASS: the class teacher sets the hand-in date';
END $t$;

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_uid FROM qd), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  PERFORM public.set_learning_quiz_homework_settings((SELECT quiz_id FROM qd), DATE '2026-10-30', NULL, NULL, NULL);
  RAISE EXCEPTION 'FAIL: another teacher changed the hand-in date';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: another teacher cannot change it';
END $t$;

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT principal_uid FROM qd), 'role', 'authenticated')::text, true);
SELECT public.set_learning_quiz_homework_settings((SELECT quiz_id FROM qd), NULL, NULL, NULL, NULL);
DO $t$ BEGIN
  IF (SELECT due_date FROM public.learning_quizzes WHERE id = (SELECT quiz_id FROM qd)) IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: the principal could not clear the hand-in date';
  END IF;
  RAISE NOTICE 'PASS: the principal can change or clear it';
END $t$;
RESET ROLE;

ROLLBACK;
